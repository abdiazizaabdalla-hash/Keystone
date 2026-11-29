import { NextRequest, NextResponse } from 'next/server';
import { isDealLocked, LOCKED_MESSAGE } from '@/lib/closedLock';
import { syncDocumentToChecklist } from '@/lib/documentSync';
import { supabaseServer } from '@/lib/supabase';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { assertTrialActive, TrialExpiredError } from '@/lib/trial';
import { isValidCategory, isValidDocumentType, typesForCategory, DEFAULT_CATEGORY_KEY, DEFAULT_DOCUMENT_TYPE } from '@/lib/documentTaxonomy';
import { authorizeDeal, actsAsCollaborator, assertTrialForOwnWork } from '@/lib/authorize';
import { isAgentUser, isCollaboratorOnly } from '@/lib/agentPortal';
import { logAudit } from '@/lib/audit';
import { queueDealNotification } from '@/lib/notifications';
import { emitDealEvent } from '@/lib/automation/events';
import { IncomingError, parseUploadRequest, removeIncoming } from '@/lib/incomingUploads';

const BUCKET = 'transaction-documents';
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

// Allowlist of document types a transaction file legitimately needs. Anything
// else (scripts, executables, HTML/SVG that could run in a browser, archives)
// is refused. The stored content type is derived from the extension rather
// than trusted from the browser.
const ALLOWED_UPLOAD_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  txt: 'text/plain',
  rtf: 'application/rtf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  tif: 'image/tiff',
  tiff: 'image/tiff',
};
const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 hour

let bucketEnsured = false;
async function ensureBucket() {
  if (bucketEnsured) return;
  try {
    const { data: buckets, error: listError } = await supabaseServer.storage.listBuckets();
    if (listError) {
      // Can't confirm either way — don't block reads/writes on a listing
      // call that isn't essential; upload/download will surface their own
      // clear error if the bucket genuinely doesn't exist.
      console.warn('Warning: could not list storage buckets', listError);
      return;
    }
    const exists = buckets?.some((b) => b.name === BUCKET);
    if (!exists) {
      const { error } = await supabaseServer.storage.createBucket(BUCKET, { public: false });
      // Ignore races where the bucket already exists — Supabase Storage has
      // been observed to surface this as a generic row-level-security
      // violation on the underlying insert rather than a clean
      // "already exists" message, so treat both as non-fatal.
      if (error && !/already exists|row-level security/i.test(error.message)) {
        throw error;
      }
    }
    bucketEnsured = true;
  } catch (err) {
    console.warn('Warning: ensureBucket check failed, proceeding anyway', err);
  }
}

// Verifies the requesting user may act on this transaction's documents.
// Returns the transaction row (with agent_id) once ownership is confirmed.
//
// `readOnly` widens the check to the caller's whole visible team (same
// rule as /api/transactions, /api/agents, /api/tasks -- see
// getVisibleTcUserIds): a Team owner can VIEW a teammate's documents,
// not just their own. Uploading, marking signed, and deleting stay
// scoped to the direct owner only, matching how every other mutation in
// this codebase (creating/deleting a transaction, an agent, an invoice)
// is deliberately kept owner-only even though team owners can see more
// than they can edit. Fixed 2026-09 -- this previously 403'd a team
// owner just opening a teammate's transaction's document list.
async function assertTransactionAccess(
  transactionId: string,
  user: { id: string; app_metadata?: Record<string, unknown> | null },
  isAdmin: boolean,
  { readOnly = false, allowAgent = false }: { readOnly?: boolean; allowAgent?: boolean } = {}
) {
  return authorizeDeal(user, isAdmin, transactionId, {
    scope: readOnly ? 'team' : 'owner',
    collaborators: allowAgent,
    deniedMessage: 'You do not have permission to access documents for this transaction',
  });
}

export async function GET(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    const transactionId = request.nextUrl.searchParams.get('transactionId');

    if (!transactionId) {
      return NextResponse.json({ error: 'transactionId is required' }, { status: 400 });
    }

    await assertTransactionAccess(transactionId, user, isAdmin, {
      readOnly: true,
      allowAgent: true,
    });
    await ensureBucket();

    const { data: docs, error } = await supabaseServer
      .from('documents')
      .select('*')
      .eq('transaction_id', transactionId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const docList = docs || [];

    // Attach a short-lived signed URL to each document so the private
    // bucket's files can be viewed/downloaded from the browser.
    const withUrls = await Promise.all(
      docList.map(async (doc) => {
        const { data: signed } = await supabaseServer.storage
          .from(BUCKET)
          .createSignedUrl(doc.storage_path, SIGNED_URL_TTL_SECONDS);
        return { ...doc, url: signed?.signedUrl || null };
      })
    );

    return NextResponse.json(withUrls);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error fetching documents:', error);
    return NextResponse.json({ error: 'Failed to fetch documents' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  // Files over the host's ~4.5 MB body limit arrive already in storage (see lib/incomingUploads.ts); clean them up when done.
  let incomingPaths: string[] = [];
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    const callerIsAgent = isAgentUser(user);
    // Agents aren't TCs and have no plan/trial of their own -- the trial
    // gate is about whether the TC's account can keep creating/editing,
    // not whether an agent they've invited can upload a document.
    if (!callerIsAgent) {
      await assertTrialActive(user);
    }

    // Either a small multipart upload or JSON naming a file already sent straight to storage.
    const parsed = await parseUploadRequest(request, user.id, ALLOWED_UPLOAD_TYPES, 1);
    incomingPaths = parsed.incomingPaths;
    const file = parsed.files[0];
    const transactionId = parsed.field('transactionId');
    const taskId = parsed.field('taskId'); // optional — associates with a checklist stage
    const categoryRaw = parsed.field('category');
    const documentTypeRaw = parsed.field('documentType');
    const requiresSignatureRaw = parsed.field('requiresSignature'); // optional — defaults to true

    if (!file) {
      return NextResponse.json({ error: 'file is required' }, { status: 400 });
    }
    if (typeof transactionId !== 'string' || !transactionId) {
      return NextResponse.json({ error: 'transactionId is required' }, { status: 400 });
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'File exceeds the 25MB limit' }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: 'That file is empty' }, { status: 400 });
    }
    const fileExtension = (file.name.split('.').pop() || '').toLowerCase();
    const allowedContentType = ALLOWED_UPLOAD_TYPES[fileExtension];
    if (!allowedContentType) {
      return NextResponse.json(
        { error: 'This file type isn\'t supported. Upload a PDF, Word or Excel file, an image, or a text/CSV file.' },
        { status: 400 }
      );
    }

    const category = typeof categoryRaw === 'string' && categoryRaw ? categoryRaw : DEFAULT_CATEGORY_KEY;
    const documentType = typeof documentTypeRaw === 'string' && documentTypeRaw ? documentTypeRaw : DEFAULT_DOCUMENT_TYPE;
    // Most documents in a real-estate file need a signature; only treat it
    // as "no signature needed" when the caller explicitly said so.
    const requiresSignature = requiresSignatureRaw !== 'false';
    // A Documents upload (by the agent or the TC) goes straight onto the
    // client's page when the agent turned on "share new documents" for this
    // deal. Message attachments never do: only the Documents uploaders set
    // fromDocuments.
    let shareWithClient = false;
    if (parsed.field('fromDocuments') === 'true' && typeof transactionId === 'string') {
      const { data: shareRow } = await supabaseServer
        .from('transactions')
        .select('client_share_new_documents')
        .eq('id', transactionId)
        .maybeSingle();
      shareWithClient = shareRow?.client_share_new_documents === true;
    }

    if (!isValidCategory(category)) {
      return NextResponse.json({ error: `Unknown document category: ${category}` }, { status: 400 });
    }
    if (!isValidDocumentType(category, documentType)) {
      return NextResponse.json(
        { error: `"${documentType}" is not a valid document type for category "${category}"` },
        { status: 400 }
      );
    }

    if (callerIsAgent) await assertTrialForOwnWork(user, isAdmin, transactionId);
    // A brokerage owner has a read-only view of the agent's deal, so they cannot add documents here.
    await assertTransactionAccess(transactionId, user, isAdmin, {
      allowAgent: true,
    });
    await ensureBucket();

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${transactionId}/${crypto.randomUUID()}-${safeName}`;

    const arrayBuffer = await file.arrayBuffer();
    const { error: uploadError } = await supabaseServer.storage
      .from(BUCKET)
      .upload(storagePath, arrayBuffer, {
        contentType: allowedContentType,
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const { data: docRow, error: insertError } = await supabaseServer
      .from('documents')
      .insert({
        transaction_id: transactionId,
        task_id: typeof taskId === 'string' && taskId ? taskId : null,
        category,
        document_type: documentType,
        file_name: file.name,
        storage_path: storagePath,
        content_type: allowedContentType,
        file_size: file.size,
        uploaded_by: user.id,
        requires_signature: requiresSignature,
        ...(shareWithClient ? { client_visible: true } : {}),
      })
      .select()
      .single();

    if (insertError) {
      // Roll back the uploaded file if the DB insert failed, so storage
      // doesn't accumulate orphaned files with no matching record.
      await supabaseServer.storage.from(BUCKET).remove([storagePath]);
      throw insertError;
    }

    const { data: signed } = await supabaseServer.storage
      .from(BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

    await logAudit(request, user, 'document.upload', { entityType: 'document', entityId: docRow.id, metadata: { transactionId, fileName: file.name, size: file.size } });
    queueDealNotification({
      transactionId: transactionId as string,
      actorUserId: user.id,
      type: 'document_added',
      title: 'Document added',
      body: file.name,
      coalesce: { title: (n) => `${n} documents added` },
    });
    // Automation events (inert unless the `automation` flag is on; never fail this request).
    await emitDealEvent(transactionId, 'document_added', { documentId: docRow.id, category, documentType });
    await syncDocumentToChecklist(transactionId as string, { id: docRow.id as string, file_name: file.name, file_size: file.size, document_type: documentType as string, task_id: (docRow.task_id as string | null) ?? null });
    if (category === 'contract_disclosures' && documentType === 'Purchase Contract') {
      await emitDealEvent(transactionId, 'contract_uploaded', { documentId: docRow.id });
    }
    return NextResponse.json({ ...docRow, url: signed?.signedUrl || null }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof TrialExpiredError) {
      return NextResponse.json(
        { error: error.message, code: 'trial_expired', trialEndsAt: error.trialEndsAt },
        { status: error.status }
      );
    }
    if (error instanceof IncomingError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error uploading document:', error);
    const msg = error instanceof Error ? error.message : 'Failed to upload document';
    return NextResponse.json({ error: msg }, { status: 500 });
  } finally {
    await removeIncoming(incomingPaths);
  }
}

// PATCH /api/documents -- lets the TC mark a document Signed/Not Signed
// after it's already been uploaded (e.g. it was signed outside Relay, on
// paper or through an existing DocuSign account), and/or flip whether a
// document requires a signature at all (some uploads -- photos, MLS
// printouts, internal notes -- never need one). These two flags plus
// everything else about a document are otherwise immutable once uploaded.
export async function PATCH(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    if (!isAgentUser(user)) {
      await assertTrialActive(user);
    }
    const body = await request.json();
    const { id, isSigned, requiresSignature, category, documentType } = body;

    if (typeof id !== 'string' || !id) {
      return NextResponse.json({ error: 'Document id is required' }, { status: 400 });
    }
    if (isSigned === undefined && requiresSignature === undefined && category === undefined && documentType === undefined) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }
    if (category !== undefined && typeof category !== 'string') {
      return NextResponse.json({ error: 'category must be a string' }, { status: 400 });
    }
    if (documentType !== undefined && typeof documentType !== 'string') {
      return NextResponse.json({ error: 'documentType must be a string' }, { status: 400 });
    }
    // Filing a document under a different category is a TC job; invited
    // agents can upload and view but not reorganise the file.
    if ((category !== undefined || documentType !== undefined) && isCollaboratorOnly(user)) {
      return NextResponse.json({ error: 'Only the coordinator can move documents' }, { status: 403 });
    }
    if (isSigned !== undefined && typeof isSigned !== 'boolean') {
      return NextResponse.json({ error: 'isSigned must be a boolean' }, { status: 400 });
    }
    if (requiresSignature !== undefined && typeof requiresSignature !== 'boolean') {
      return NextResponse.json({ error: 'requiresSignature must be a boolean' }, { status: 400 });
    }

    const { data: doc, error: fetchError } = await supabaseServer
      .from('documents')
      .select('id, transaction_id, category, document_type, file_name')
      .eq('id', id)
      .single();

    if (fetchError || !doc) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }
    if (isAgentUser(user)) {
      await assertTrialForOwnWork(user, isAdmin, doc.transaction_id);
      if ((category !== undefined || documentType !== undefined) && (await actsAsCollaborator(user, isAdmin, doc.transaction_id))) {
        return NextResponse.json({ error: 'Only the coordinator can move documents' }, { status: 403 });
      }
    }

    // Agents may toggle a document's signed / requires-signature state on
    // their own transactions -- the same as any other document mutation
    // they're allowed (upload, view). Actually *sending* a signature
    // request (and voiding one) is a separate endpoint
    // (/api/signing-requests) that deliberately stays TC-only.
    await assertTransactionAccess(doc.transaction_id, user, isAdmin, {
      allowAgent: true,
    });
    if (await isDealLocked(doc.transaction_id as string)) return NextResponse.json({ error: LOCKED_MESSAGE, code: 'locked' }, { status: 409 });

    const updates: Record<string, boolean | string> = {};
    if (isSigned !== undefined) updates.is_signed = isSigned;
    if (requiresSignature !== undefined) updates.requires_signature = requiresSignature;

    // Moving a document: validated against the same taxonomy as uploads, so
    // nothing outside the known categories/types can be written.
    let moved = false;
    if (category !== undefined || documentType !== undefined) {
      const nextCategory = category !== undefined ? category : ((doc.category as string) || DEFAULT_CATEGORY_KEY);
      if (!isValidCategory(nextCategory)) {
        return NextResponse.json({ error: `Unknown document category: ${nextCategory}` }, { status: 400 });
      }
      let nextType: string;
      if (documentType !== undefined) {
        nextType = documentType;
      } else {
        const currentType = (doc.document_type as string) || DEFAULT_DOCUMENT_TYPE;
        nextType = isValidDocumentType(nextCategory, currentType) ? currentType : typesForCategory(nextCategory)[0] || DEFAULT_DOCUMENT_TYPE;
      }
      if (!isValidDocumentType(nextCategory, nextType)) {
        return NextResponse.json({ error: `"${nextType}" is not a valid document type for category "${nextCategory}"` }, { status: 400 });
      }
      updates.category = nextCategory;
      updates.document_type = nextType;
      moved = nextCategory !== ((doc.category as string) || DEFAULT_CATEGORY_KEY) || nextType !== doc.document_type;
    }

    const { data: updated, error: updateError } = await supabaseServer
      .from('documents')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (updateError) throw updateError;

    if (moved) {
      await logAudit(request, user, 'document.move', { entityType: 'document', entityId: id, metadata: { transactionId: doc.transaction_id, from: doc.category, to: updates.category } });
    }
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof TrialExpiredError) {
      return NextResponse.json(
        { error: error.message, code: 'trial_expired', trialEndsAt: error.trialEndsAt },
        { status: error.status }
      );
    }
    console.error('Error updating document:', error);
    return NextResponse.json({ error: 'Failed to update document' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Document id is required' }, { status: 400 });
    }

    const { data: doc, error: fetchError } = await supabaseServer
      .from('documents')
      .select('id, transaction_id, storage_path')
      .eq('id', id)
      .single();

    if (fetchError || !doc) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    await assertTransactionAccess(doc.transaction_id, user, isAdmin);
    if (await isDealLocked(doc.transaction_id as string)) return NextResponse.json({ error: LOCKED_MESSAGE, code: 'locked' }, { status: 409 });

    const { error: removeError } = await supabaseServer.storage.from(BUCKET).remove([doc.storage_path]);
    if (removeError) console.warn('Warning: storage removal failed, deleting DB row anyway', removeError);

    const { error: deleteError } = await supabaseServer.from('documents').delete().eq('id', id);
    if (deleteError) throw deleteError;

    await logAudit(request, user, 'document.delete', { entityType: 'document', entityId: id, metadata: { transactionId: doc.transaction_id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error deleting document:', error);
    return NextResponse.json({ error: 'Failed to delete document' }, { status: 500 });
  }
}
