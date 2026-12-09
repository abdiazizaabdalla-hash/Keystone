'use client';

import { useEffect, useRef, useState, FormEvent, ChangeEvent, type ComponentProps } from 'react';
import { formatPhoneInput } from '@/lib/formatPhone';
import Link from 'next/link';
import InvoiceConfirmModal from '@/components/InvoiceConfirmModal';
import { useRouter } from 'next/navigation';
import ClientMessagesPanel from '@/components/ClientMessagesPanel';
import ClientShareCard from '@/components/ClientShareCard';
import AddCoordinatorModal from '@/components/AddCoordinatorModal';
import InvitePersonModal from '@/components/InvitePersonModal';
import { BUILT_IN_DEAL_TYPES } from '@/lib/dealWorkflow';
import CoordinatorStatus from '@/components/CoordinatorStatus';
import UseTemplateModal from '@/components/UseTemplateModal';
import DealStateDocs from '@/components/DealStateDocs';
import LibraryPicker from '@/components/LibraryPicker';
import DealInvoicesCard from '@/components/DealInvoicesCard';
import ManagedFileCard from '@/components/managed/ManagedFileCard';
import HandOffToManaged from '@/components/managed/HandOffToManaged';
import { isManagedBrand } from '@/lib/brand';
import CommissionBox from '@/components/CommissionBox';
import CommissionAndInvoices from '@/components/CommissionAndInvoices';
import { authFetch, AuthRequiredError } from '@/lib/authClient';
import DragHandle from '@/components/DragHandle';
import MoveMenu from '@/components/MoveMenu';
import { isDocDrag, isFileDrag, readDocDrag, startDocDrag } from '@/lib/docDrag';
import MessagePreview from '@/components/MessagePreview';
import { stagesForTaskNames } from '@/lib/transactionStages';
import { DOCUMENT_CATEGORIES, DEFAULT_CATEGORY_KEY, DEFAULT_DOCUMENT_TYPE, categoryLabel, typesForCategory, isValidDocumentType } from '@/lib/documentTaxonomy';
import { DueDateSpec, formatDisplayDate } from '@/lib/dueDates';
import DueDateControl from '@/components/DueDateControl';
import StepEmailModal from '@/components/StepEmailModal';
import ContactPicker from '@/components/ContactPicker';
import KeyDatesPanel from '@/components/KeyDatesPanel';
import OverviewSection from '@/components/OverviewSection';
import QuickMessageComposer from '@/components/QuickMessageComposer';
import { readPersona } from '@/lib/persona';
import { isFeatureOnClient } from '@/lib/features';
import { useAgentAccess } from '@/lib/useAgentAccess';
import { US_STATES, stateFromAddress } from '@/lib/usStates';
import SignatureFieldPlacer from '@/components/SignatureFieldPlacer';
import { addTemplatesToDeal, summarizeAdded } from '@/lib/addTemplatesClient';
import { FIELD_LABEL, type SigningField } from '@/lib/signingFields';
import ChatBubbles, { type ChatLine } from '@/components/chat/ChatBubbles';
import { DealCoordinatorInvoices } from '@/components/CoordinatorInvoices';
import { isClosedMessage, parseClosedMessage } from '@/lib/dealClosedMarker';
import AutomationTab from '@/components/AutomationTab';
import AutomationBanners, { useAutomationAlerts } from '@/components/AutomationAlerts';
import { closeLockState, CLOSE_GRACE_HOURS, REOPEN_REASON_MIN } from '@/lib/closedLockCore';
import { ARCHIVE_REASONS, archiveLabel, isArchived, type ArchiveReason } from '@/lib/archive';

interface Transaction {
  id: string;
  agent_id: string;
  file_number: string;
  property_address: string;
  purchase_price: number;
  status: string;
  checklist_template_name?: string | null;
  acceptance_date?: string | null;
  closing_date?: string | null;
  /** When the deal was marked Closed; the 72-hour undo window and the lock count from here (lib/closedLockCore.ts). */
  closed_at?: string | null;
  property_state?: string | null;
  deal_type?: string | null;
  inbound_token?: string | null;
  /** Someone else owns this deal and added you to it. */
  shared?: boolean;
  /** True only for the account that owns the deal: the Automation and Tracker tabs belong to it alone. */
  canAutomate?: boolean;
  /** A shared deal seen by a coordinator whose trial ended: view and light updates only until they subscribe. */
  limited?: boolean;
  /** Set when the deal did not close and was archived (lib/archive.ts). */
  archived_at?: string | null;
  archive_reason?: string | null;
  archive_note?: string | null;
  shared_agent?: Agent | null;
  /** For a deal shared with you: your own record for that agent (your fees). */
  tc_agent?: Agent | null;
}

interface TransactionEmailAttachment {
  id: string;
  fileName: string;
  fileSize: number | null;
  contentType: string | null;
  url: string | null;
}

interface TransactionEmail {
  id: string;
  from_email: string;
  from_name: string | null;
  subject: string | null;
  body_text: string | null;
  body_html: string | null;
  received_at: string;
  attachments: TransactionEmailAttachment[];
}

interface Task {
  id: string;
  transaction_id: string;
  name: string;
  completed: boolean;
  due_date?: string | null;
  due_date_spec?: DueDateSpec | null;
  waiting_on?: string | null;
  waiting_on_since?: string | null;
  client_visible?: boolean;
  /** A document arrived for this step and nobody has reviewed it yet (set by the assistant; never completes the step). */
  needs_review?: boolean;
  received_at?: string | null;
}

interface Agent {
  id: string;
  name: string;
  brokerage?: string | null;
  commission_percent: number;
  flat_fee: number;
  email?: string | null;
  phone?: string | null;
}

// A person or company involved in this specific deal besides the agent
// (buyer, seller, lender, title/escrow, etc.) -- the agent's own contact
// info comes from the Agent record above instead, see the Contacts
// section below.
interface Contact {
  id: string;
  transaction_id: string;
  role: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  position: number;
}

// A blank "add another contact" box that only becomes a real, saved
// Contact once the user types something into it and blurs -- so the
// handful of empty boxes we show by default never pollute the database.
interface DraftContact {
  draftId: string;
  role: string;
  name: string;
  email: string;
  phone: string;
}

interface Invoice {
  id: string;
  invoice_number: string;
  amount_owed: number;
  paid: boolean;
  paid_at: string | null;
  paid_amount: number | null;
  refunded?: boolean;
  due_date: string;
}

interface DocumentItem {
  id: string;
  transaction_id: string;
  task_id: string | null;
  category: string | null;
  document_type: string | null;
  file_name: string;
  storage_path: string;
  content_type: string | null;
  file_size: number | null;
  is_signed: boolean;
  requires_signature: boolean;
  client_visible?: boolean;
  created_at: string;
  url: string | null;
}

interface SigningRequestItem {
  id: string;
  document_id: string | null;
  signer_name: string;
  signer_email: string;
  source_file_name: string;
  status: 'pending' | 'signed' | 'voided' | 'declined';
  signed_at: string | null;
  signed_document_id: string | null;
  decline_reason?: string | null;
  created_at: string;
  distribute_to?: { email: string; name?: string; title?: string }[];
  distributed_at?: string | null;
  distribution_error?: string | null;
  group_id?: string | null;
  signing_order?: number;
  awaiting_turn?: boolean;
}

interface ExternalLink {
  id: string;
  scope: 'document' | 'dates' | 'progress';
  document_id: string | null;
  document_file_name?: string | null;
  recipient_label: string | null;
  client_name?: string | null;
  client_note?: string | null;
  token: string;
  expires_at: string;
  revoked_at: string | null;
  last_accessed_at: string | null;
  access_count: number;
  created_at: string;
}

// Same idea for the email field -- email addresses never contain
// whitespace, so strip it live instead of waiting until blur to catch a
// stray space from typing or a pasted value.
function formatEmailInput(value: string): string {
  return value.replace(/\s+/g, '');
}

// navigator.clipboard.writeText can reject with NotAllowedError even on a
// direct user click -- e.g. the Permissions-Policy denies clipboard-write,
// or (seen in testing) the browser has the clipboard-write permission
// explicitly set to "denied" rather than "prompt". When that happens, fall
// back to the old execCommand('copy') path: it copies via text selection
// rather than the Permissions-gated API, so it still works in exactly the
// cases where the Clipboard API is blocked. Returns whether either path
// actually succeeded, so callers can show real failure feedback instead of
// a button that silently does nothing.
async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '0';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
}

type TxTab = 'overview' | 'checklist' | 'documents' | 'messages' | 'people' | 'automation';
const TX_TABS: { id: TxTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'documents', label: 'Documents' },
  { id: 'messages', label: 'Messages' },
  { id: 'people', label: 'Contacts' },
  { id: 'automation', label: 'Automation' },
];

/**
 * One deal. `ownerView` is a brokerage owner looking at an agent's deal: the same page, read-only, without the
 * conversations with the coordinator and clients, with document upload and the commission box still working.
 */
export default function TransactionDetail({ id, ownerView = false }: { id: string; ownerView?: boolean }) {
  const router = useRouter();
  const resolvedParams = { id };
  const [tab, setTab] = useState<TxTab>('overview');
  const selectTab = (next: TxTab) => {
    setTab(next);
    try {
      window.history.replaceState(null, '', `#${next}`);
    } catch {
      /* non-fatal */
    }
  };
  // Deep links like /dashboard/transactions/<id>#documents open that tab.
  useEffect(() => {
    const h = window.location.hash.replace('#', '');
    if (h === 'tracker') setTab('automation');
    else if (TX_TABS.some((t) => t.id === h) && !(ownerView && h === 'messages')) setTab(h as TxTab);
  }, [ownerView]);
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  // Archiving a deal that did not close: pick a reason, optionally add a note. Nothing is deleted and it can be restored.
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveReason, setArchiveReason] = useState<ArchiveReason>('fell_through');
  const [archiveNote, setArchiveNote] = useState('');
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  // Automations belong to the account that owns the deal: nobody it is shared with, no teammate, no brokerage owner looking in.
  const canAutomate = !ownerView && isFeatureOnClient('automation') && transaction?.canAutomate === true;
  const autoAlerts = useAutomationAlerts({ transactionId: id, enabled: canAutomate });
  const [tasks, setTasks] = useState<Task[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  // A brokerage owner whose agent has switched off file access sees document names only.
  const [documentsLocked, setDocumentsLocked] = useState(false);
  const [signingRequests, setSigningRequests] = useState<SigningRequestItem[]>([]);
  const [requestingSignatureDocId, setRequestingSignatureDocId] = useState<string | null>(null);
  const [signerNameDraft, setSignerNameDraft] = useState('');
  const [signerEmailDraft, setSignerEmailDraft] = useState('');
  // Signature spots the TC placed on the PDF for this request (empty = signature goes on a certificate page).
  // Additional signers after the first (who signs in the order listed).
  const [extraSignersDraft, setExtraSignersDraft] = useState<{ name: string; email: string }[]>([]);
  const [fieldsDraft, setFieldsDraft] = useState<SigningField[]>([]);
  const [placerOpen, setPlacerOpen] = useState(false);
  // "Email a signed copy to others" -- optional, collapsed by default.
  const [copyEnabledDraft, setCopyEnabledDraft] = useState(false);
  const [copyRecipientsDraft, setCopyRecipientsDraft] = useState<{ email: string; name: string; title: string }[]>([]);
  const [copySubjectDraft, setCopySubjectDraft] = useState('Signed: {{document}} - {{property}}');
  const [copyMessageDraft, setCopyMessageDraft] = useState(
    'Hi {{recipient_name}},\n\nAttached is the signed copy of {{document}} for {{property}} (file #{{file_number}}), signed by {{signer}} on {{signed_date}}.\n\nPlease let me know if you need anything else.'
  );
  const [isSendingSignatureRequest, setIsSendingSignatureRequest] = useState(false);
  const [signatureRequestError, setSignatureRequestError] = useState<string | null>(null);
  const [agentName, setAgentName] = useState('');
  const [agent, setAgent] = useState<Agent | null>(null);
  // Every agent this TC has added -- feeds the "pick an agent" menu in Agent Portal Access.
  const [allAgents, setAllAgents] = useState<Agent[]>([]);

  // Compliance/audit export -- a one-button, timestamped PDF snapshot
  // of this deal's documents, messages, and checklist (see
  // /api/transactions/[id]/compliance-export). No state kept beyond the
  // in-flight/error flags -- it's a one-shot download, nothing to list.
  const [isExportingCompliance, setIsExportingCompliance] = useState(false);
  const [complianceExportError, setComplianceExportError] = useState<string | null>(null);

  // Scoped external access -- magic-link, no-login views for a lender,
  // title company, or inspector: either one document, or just this
  // deal's key dates (see /api/transactions/[id]/external-links and the
  // public /external/[token] page). `externalLinks` is this
  // transaction's own link list; the create form's fields double as
  // that form's draft state.
  const [externalLinks, setExternalLinks] = useState<ExternalLink[]>([]);
  const [externalLinksError, setExternalLinksError] = useState<string | null>(null);
  const [showCreateLinkForm, setShowCreateLinkForm] = useState(false);
  const [newLinkScope, setNewLinkScope] = useState<'document' | 'dates' | 'progress'>('dates');
  // Client progress links: who it's for, a short note, and which
  // checklist steps the client gets to see (default: all of them).
  const [newClientName, setNewClientName] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientNote, setNewClientNote] = useState('');
  const [clientStepIds, setClientStepIds] = useState<string[]>([]);
  const [editingStepsLinkId, setEditingStepsLinkId] = useState<string | null>(null);
  const [isSavingSteps, setIsSavingSteps] = useState(false);
  const [newLinkDocumentId, setNewLinkDocumentId] = useState('');
  const [newLinkRecipientLabel, setNewLinkRecipientLabel] = useState('');
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [revokingLinkId, setRevokingLinkId] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [copyFailedLinkId, setCopyFailedLinkId] = useState<string | null>(null);

  // "Contacts" section, directly under the Checklist card: the agent
  // (read-only here, sourced from `agent` above) plus any other parties
  // the TC types in by hand. `contacts` are rows already saved to the
  // database; `draftContacts` are blank/in-progress boxes that only get
  // POSTed once the user actually puts something in them (see
  // handleDraftContactBlur below). A saved contact displays as a compact
  // read-only card (matching the Agent row above) until its `id` is in
  // `editingContactId`, so the section stays readable once it's filled in
  // instead of showing a wall of input boxes.
  const [contacts, setContacts] = useState<Contact[]>([]);
  // Checklist step whose email template is open (see StepEmailModal).
  const [emailTask, setEmailTask] = useState<Task | null>(null);
  const [draftContacts, setDraftContacts] = useState<DraftContact[]>([]);
  const [savingContactId, setSavingContactId] = useState<string | null>(null);
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const draftIdCounterRef = useRef(0);

  const makeDraftContact = (): DraftContact => {
    draftIdCounterRef.current += 1;
    return { draftId: `draft-${draftIdCounterRef.current}`, role: '', name: '', email: '', phone: '' };
  };
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [isCreatingInvoice, setIsCreatingInvoice] = useState(false);
  const [createInvoiceError, setCreateInvoiceError] = useState<string | null>(null);
  const [isClosingAndInvoicing, setIsClosingAndInvoicing] = useState(false);
  const [invoiceConfirm, setInvoiceConfirm] = useState<null | 'create' | 'close'>(null);
  const [isMarkingInvoicePaid, setIsMarkingInvoicePaid] = useState(false);
  const [markInvoicePaidError, setMarkInvoicePaidError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [savingDateField, setSavingDateField] = useState<'acceptanceDate' | 'closingDate' | 'propertyState' | 'dealType' | null>(null);
  const [customDealTypes, setCustomDealTypes] = useState<string[]>([]);
  useEffect(() => {
    (async () => {
      try {
        const res = await authFetch('/api/deal-workflow');
        if (res.ok) setCustomDealTypes(((await res.json()) as { customTypes?: string[] }).customTypes ?? []);
      } catch {
        // Optional list; the built-in types still show.
      }
    })();
  }, []);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [isDeletingTransaction, setIsDeletingTransaction] = useState(false);

  // Switching this transaction's checklist template (separate from the
  // Settings page, which manages the templates themselves).
  const [templates, setTemplates] = useState<{ id: string; name: string; steps: { name: string; dueDate?: DueDateSpec | null }[] }[]>([]);
  const [isChangingTemplate, setIsChangingTemplate] = useState(false);
  const [templateSelection, setTemplateSelection] = useState('');
  const [isSavingTemplateChange, setIsSavingTemplateChange] = useState(false);
  const [templateChangeError, setTemplateChangeError] = useState<string | null>(null);

  // Document management: category-based upload form + search + per-category
  // expand/collapse, kept separate from the checklist state above.
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadCategory, setUploadCategory] = useState(DOCUMENT_CATEGORIES[0].key);
  const [uploadDocType, setUploadDocType] = useState(DOCUMENT_CATEGORIES[0].types[0]);
  const [uploadStageTaskId, setUploadStageTaskId] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadRequiresSignature, setUploadRequiresSignature] = useState(true);
  const [docSearch, setDocSearch] = useState('');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});

  // Agent portal access: who's been invited/accepted onto this
  // transaction, plus the per-transaction message thread with them.
  const [agentInvites, setAgentInvites] = useState<
    { id: string; email: string; status: string; created_at: string }[]
  >([]);
  const [acceptedAgentUsers, setAcceptedAgentUsers] = useState<
    { userId: string; email: string; addedAt: string }[]
  >([]);
  // False until the access list has loaded once, so the header never claims "no access" while it is still loading.
  const [agentAccessLoaded, setAgentAccessLoaded] = useState(false);
  const [inviteEmailDraft, setInviteEmailDraft] = useState('');
  const [isInvitingAgent, setIsInvitingAgent] = useState(false);
  const [inviteMessage, setInviteMessage] = useState('');
  // An agent with their own workspace: their deals talk to clients and a coordinator, not to "an agent on the portal".
  const [isAgentAcct, setIsAgentAcct] = useState(false);
  const [showAddCoordinator, setShowAddCoordinator] = useState(false);
  const [showInviteAgent, setShowInviteAgent] = useState(false);
  // One more agent on the deal (a buyer's or co-listing agent), saved as a person on it.
  const [showAddAgentPerson, setShowAddAgentPerson] = useState(false);
  const [useTemplate, setUseTemplate] = useState<{ mode: 'all' | 'documents'; initial?: { id: string; kind: 'email' | 'letter' | 'form'; name: string; description: string | null; states: string[] } } | null>(null);
  const [recentNote, setRecentNote] = useState('');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const { readOnly: readOnlyAgent } = useAgentAccess();
  const [recentTemplates, setRecentTemplates] = useState<Array<{ id: string; kind: 'email' | 'letter' | 'form'; name: string; description: string | null; states: string[] }>>([]);
  const [recentKey, setRecentKey] = useState(0);
  const templatesOn = isFeatureOnClient('templates');
  useEffect(() => {
    if (!templatesOn || ownerView) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch('/api/templates?kinds=letter,form&recent=4');
        if (!cancelled && res.ok) setRecentTemplates(await res.json());
      } catch {
        /* quick access is a convenience; the page works without it */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [templatesOn, recentKey]);
  const [clientFormSignal, setClientFormSignal] = useState(0);
  // The direct conversation with the other professional on the deal exists once someone else is on it.
  const hasThread = Boolean(transaction?.shared) || acceptedAgentUsers.length > 0;
  // The page is read-only for a brokerage owner looking at an agent's deal, and for a coordinator whose trial ended on a deal shared with them.
  const locked = ownerView || Boolean(transaction?.limited);
  const lockInfo = closeLockState(transaction?.status, transaction?.closed_at);
  const closeLocked = lockInfo.state === 'locked';
  // Closing (and reopening a locked file) asks for a deliberate confirmation instead of a single click on a dropdown.
  const [statusPrompt, setStatusPrompt] = useState<{ mode: 'close' | 'reopen'; target: string } | null>(null);
  const [promptText, setPromptText] = useState('');
  // The coordinator an agent invited who has not accepted yet (an agent's invites on a deal are only ever to a coordinator).
  const pendingCoordinator = agentInvites.find((i) => i.status !== 'accepted') ?? null;
  // Which side your own message bubbles are on.
  const mySide: 'tc' | 'agent' = isAgentAcct ? 'agent' : 'tc';
  const otherPartyName = isAgentAcct ? 'Coordinator' : agentName;
  useEffect(() => { setIsAgentAcct(ownerView || readPersona().workspace === true); }, [ownerView]);
  const [ownerKeyDates, setOwnerKeyDates] = useState<ComponentProps<typeof KeyDatesPanel>['readOnlyDates']>([]);
  const [messages, setMessages] = useState<
    {
      id: string;
      sender_id: string;
      sender_role: 'tc' | 'agent';
      body: string;
      created_at: string;
      attachment_document_id?: string | null;
      attachment?: { id: string; fileName: string; url: string | null; contentType: string | null; fileSize: number | null } | null;
    }[]
  >([]);
  const chatLines: ChatLine[] = messages.map((m) => {
    const mine = m.sender_role === mySide;
    if (isClosedMessage(m.body)) {
      const { who, when } = parseClosedMessage(m.body);
      return { id: m.id, senderKey: m.sender_id, senderName: who, mine, body: '', createdAt: m.created_at, system: { tone: 'success' as const, title: mine ? 'You closed this deal' : `${who} closed this deal`, detail: when ? `Closed ${when}. Every step is complete.` : 'Every step is complete.' } };
    }
    return {
      id: m.id,
      senderKey: m.sender_id,
      senderName: mine ? 'You' : otherPartyName,
      mine,
      body: m.body || '',
      createdAt: m.created_at,
      tag: m.sender_role === 'agent' ? 'Agent' : 'Coordinator',
      attachment: m.attachment ? { fileName: m.attachment.fileName, url: m.attachment.url } : null,
    };
  });
  // The fees an invoice would use: on a deal shared with you, your own record for that agent, not theirs.
  const feeAgent = transaction?.shared ? (transaction.tc_agent ?? null) : agent;
  const closedNote = (() => {
    const line = [...messages].reverse().find((m) => isClosedMessage(m.body));
    if (!line) return null;
    const { who, when } = parseClosedMessage(line.body);
    return { byMe: line.sender_role === mySide, who, when };
  })();
  const chatListRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = chatListRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, tab]);
  const [emails, setEmails] = useState<TransactionEmail[]>([]);
  const [expandedEmailId, setExpandedEmailId] = useState<string | null>(null);
  const [deletingEmailId, setDeletingEmailId] = useState<string | null>(null);
  const [copiedInboundAddress, setCopiedInboundAddress] = useState(false);
  const [inboundCopyFailed, setInboundCopyFailed] = useState(false);
  const [messageDraft, setMessageDraft] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<{ id: string; fileName: string } | null>(null);
  const [isAttachingFile, setIsAttachingFile] = useState(false);
  const [attachError, setAttachError] = useState('');
  const messageFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchData();
    if (ownerView) return; // The owner sees the deal itself, not the conversations or the coordinator setup around it.
    fetchTemplates();
    fetchSigningRequests();
    fetchAgentAccess();
    fetchMessages();
    fetchEmails();
    fetchExternalLinks();
  }, [resolvedParams.id]);

  // Poll for new messages so the thread updates without a manual reload
  // -- this app doesn't use Supabase Realtime anywhere else, so a plain
  // interval (paused while the tab isn't visible) is the lowest-risk way
  // to get "live enough" messaging here. Mirrors the same effect on the
  // agent side, agent/transactions/[id]/page.tsx.
  useEffect(() => {
    if (ownerView) return;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchMessages();
    }, 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedParams.id]);

  // Who currently has (or has been invited to have) agent-portal access
  // to this transaction -- non-fatal if this fails, the section just
  // shows as empty.
  const fetchAgentAccess = async () => {
    try {
      const res = await authFetch(`/api/agent-invites?transactionId=${resolvedParams.id}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.invites)) setAgentInvites(data.invites);
      if (Array.isArray(data.agents)) setAcceptedAgentUsers(data.agents);
      setAgentAccessLoaded(true);
    } catch {
      // ignore
    }
  };

  const fetchMessages = async () => {
    try {
      const res = await authFetch(`/api/messages?transactionId=${resolvedParams.id}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) setMessages(data);
    } catch {
      // ignore
    }
  };

  const fetchEmails = async () => {
    try {
      const res = await authFetch(`/api/email/inbound?transactionId=${resolvedParams.id}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) setEmails(data);
    } catch {
      // ignore -- the Communication card just shows nothing if this fails.
    }
  };

  // This transaction's own inbound-email address -- forward/CC mail
  // about the deal here and it threads onto the transaction (see
  // src/app/api/email/inbound/route.ts). null until an inbound domain
  // is actually configured (NEXT_PUBLIC_INBOUND_EMAIL_DOMAIN), so the
  // Communication card can show a setup note instead of a broken address.
  const inboundDomain = process.env.NEXT_PUBLIC_INBOUND_EMAIL_DOMAIN;
  const inboundAddress =
    transaction?.inbound_token && inboundDomain ? `deal-${transaction.inbound_token}@${inboundDomain}` : null;

  const handleCopyInboundAddress = async () => {
    if (!inboundAddress) return;
    const ok = await copyTextToClipboard(inboundAddress);
    if (ok) {
      setInboundCopyFailed(false);
      setCopiedInboundAddress(true);
      setTimeout(() => setCopiedInboundAddress(false), 2000);
    } else {
      // Both the Clipboard API and the execCommand fallback failed (e.g.
      // clipboard-write permission is denied at the browser level, not
      // just missing). Say so instead of leaving the button looking like
      // it did nothing -- the address is still right there to select by
      // hand.
      setInboundCopyFailed(true);
      setTimeout(() => setInboundCopyFailed(false), 4000);
    }
  };

  const handleAttachFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !transaction) return;
    try {
      setIsAttachingFile(true);
      setAttachError('');
      const formData = new FormData();
      formData.append('file', file);
      formData.append('transactionId', transaction.id);
      formData.append('category', DEFAULT_CATEGORY_KEY);
      formData.append('documentType', DEFAULT_DOCUMENT_TYPE);
      formData.append('requiresSignature', 'false');
      const res = await authFetch('/api/documents', { method: 'POST', body: formData });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to attach file');
      setPendingAttachment({ id: result.id, fileName: result.file_name });
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setAttachError(error instanceof Error ? error.message : 'Failed to attach file');
    } finally {
      setIsAttachingFile(false);
    }
  };

  const handleSendMessage = async () => {
    const text = messageDraft.trim();
    if ((!text && !pendingAttachment) || !transaction) return;
    try {
      setSendingMessage(true);
      const res = await authFetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionId: transaction.id,
          body: text,
          ...(pendingAttachment ? { attachmentDocumentId: pendingAttachment.id } : {}),
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to send message');
      setMessages((prev) => [...prev, result]);
      setMessageDraft('');
      setPendingAttachment(null);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error sending message:', error);
    } finally {
      setSendingMessage(false);
    }
  };

  // Opens the Contacts tab and brings the "Agent portal access" box into view.
  const showPortalBox = () => {
    selectTab('people');
    window.setTimeout(() => document.getElementById('agent-portal-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
  };

  // `emailOverride` lets the header's Invite link send straight to the deal's agent without opening anything.
  const handleInviteAgent = async (emailOverride?: string) => {
    const email = (emailOverride ?? inviteEmailDraft).trim();
    if (!email || !transaction) return;
    try {
      setIsInvitingAgent(true);
      setInviteMessage('');
      const res = await authFetch('/api/agent-invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId: transaction.id, email }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to send invite');
      if (!emailOverride) setInviteEmailDraft('');
      setInviteMessage(`Invite sent to ${email}.`);
      await fetchAgentAccess();
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setInviteMessage(error instanceof Error ? error.message : 'Failed to send invite');
    } finally {
      setIsInvitingAgent(false);
    }
  };

  // "Resend invitation" on a coordinator who has not accepted yet (the agent's own deal page).
  const [resendingCoordinator, setResendingCoordinator] = useState(false);
  const [resendNote, setResendNote] = useState('');
  const handleResendCoordinator = async (email: string) => {
    if (!transaction) return;
    try {
      setResendingCoordinator(true);
      setResendNote('');
      const res = await authFetch('/api/agent-invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId: transaction.id, email, inviteeRole: 'tc', resend: true }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || 'Failed to send the invitation again');
      setResendNote(`Invitation sent again to ${email}.`);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setResendNote(error instanceof Error ? error.message : 'Failed to send the invitation again');
    } finally {
      setResendingCoordinator(false);
    }
  };

  // Available checklist templates for the switcher below — non-fatal if
  // this fails, the switcher just won't offer any options.
  const fetchTemplates = async () => {
    try {
      const res = await authFetch('/api/checklist-templates');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.templates)) setTemplates(data.templates);
    } catch {
      // ignore
    }
  };

  // Signature requests for this transaction's documents -- non-fatal if
  // this fails, the Documents section just won't show any status badges.
  const fetchSigningRequests = async () => {
    try {
      const res = await authFetch(`/api/signing-requests?transactionId=${resolvedParams.id}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) setSigningRequests(data);
    } catch {
      // ignore
    }
  };

  // Compliance/audit export -- streams the PDF straight to a download,
  // same blob-URL pattern as the invoice PDF download
  // (dashboard/invoices/[id]/page.tsx handleDownloadPdf).
  const handleExportCompliance = async () => {
    setComplianceExportError(null);
    try {
      setIsExportingCompliance(true);
      const response = await authFetch(`/api/transactions/${resolvedParams.id}/compliance-export`);
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Failed to generate compliance export');
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${transaction?.file_number || 'transaction'}-compliance-export.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setComplianceExportError(error instanceof Error ? error.message : 'Failed to generate compliance export');
    } finally {
      setIsExportingCompliance(false);
    }
  };

  // Scoped external access: fetch this transaction's link list, create
  // a new one, revoke one, and a small clipboard-copy helper for the
  // list's "Copy link" buttons.
  const fetchExternalLinks = async () => {
    try {
      const res = await authFetch(`/api/transactions/${resolvedParams.id}/external-links`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) setExternalLinks(data);
    } catch {
      // ignore
    }
  };

  // Pre-tick the steps already shared on this deal, or every step the first time.
  const openProgressForm = () => {
    setNewLinkScope('progress');
    setClientStepIds(() => {
      const shared = tasks.filter((t) => t.client_visible).map((t) => t.id);
      return shared.length > 0 ? shared : tasks.map((t) => t.id);
    });
  };

  const toggleClientStep = (id: string) =>
    setClientStepIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handleSaveClientSteps = async () => {
    setExternalLinksError(null);
    try {
      setIsSavingSteps(true);
      const res = await authFetch(`/api/transactions/${resolvedParams.id}/client-steps`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visibleTaskIds: clientStepIds }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save steps');
      setTasks((prev) => prev.map((t) => ({ ...t, client_visible: clientStepIds.includes(t.id) })));
      setEditingStepsLinkId(null);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setExternalLinksError(error instanceof Error ? error.message : 'Failed to save steps');
    } finally {
      setIsSavingSteps(false);
    }
  };

  const renderStepPicker = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-400">Steps your client can see</p>
        <div className="flex gap-3">
          <button type="button" onClick={() => setClientStepIds(tasks.map((t) => t.id))} className="text-xs text-blue-400 hover:text-blue-300">
            Select all
          </button>
          <button type="button" onClick={() => setClientStepIds([])} className="text-xs text-slate-400 hover:text-slate-300">
            None
          </button>
        </div>
      </div>
      <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
        {tasks.map((t) => (
          <label key={t.id} className="flex items-start gap-2 text-sm text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={clientStepIds.includes(t.id)}
              onChange={() => toggleClientStep(t.id)}
              className="mt-1"
            />
            <span>{t.name}</span>
          </label>
        ))}
      </div>
    </div>
  );

  const handleCreateExternalLink = async () => {
    setExternalLinksError(null);
    if (newLinkScope === 'document' && !newLinkDocumentId) {
      setExternalLinksError('Choose a document to share.');
      return;
    }
    try {
      setIsCreatingLink(true);
      const response = await authFetch(`/api/transactions/${resolvedParams.id}/external-links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: newLinkScope,
          documentId: newLinkScope === 'document' ? newLinkDocumentId : undefined,
          recipientLabel: newLinkRecipientLabel.trim() || undefined,
          clientName: newLinkScope === 'progress' ? newClientName.trim() || undefined : undefined,
          clientEmail: newLinkScope === 'progress' ? newClientEmail.trim() || undefined : undefined,
          clientNote: newLinkScope === 'progress' ? newClientNote.trim() || undefined : undefined,
          visibleTaskIds: newLinkScope === 'progress' ? clientStepIds : undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to create link');
      setExternalLinks((prev) => [data, ...prev]);
      if (newLinkScope === 'progress') {
        setTasks((prev) => prev.map((t) => ({ ...t, client_visible: clientStepIds.includes(t.id) })));
      }
      setShowCreateLinkForm(false);
      setNewLinkDocumentId('');
      setNewLinkRecipientLabel('');
      setNewClientName('');
      setNewClientEmail('');
      setNewClientNote('');
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setExternalLinksError(error instanceof Error ? error.message : 'Failed to create link');
    } finally {
      setIsCreatingLink(false);
    }
  };

  const handleRevokeExternalLink = async (linkId: string) => {
    if (!confirm('Revoke this link? Anyone who still has it will no longer be able to open it.')) return;
    try {
      setRevokingLinkId(linkId);
      const response = await authFetch(`/api/transactions/${resolvedParams.id}/external-links/${linkId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Failed to revoke link');
      }
      setExternalLinks((prev) =>
        prev.map((l) => (l.id === linkId ? { ...l, revoked_at: new Date().toISOString() } : l))
      );
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setExternalLinksError(error instanceof Error ? error.message : 'Failed to revoke link');
    } finally {
      setRevokingLinkId(null);
    }
  };

  const handleCopyExternalLink = async (link: ExternalLink) => {
    const url = `${window.location.origin}/external/${link.token}`;
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopyFailedLinkId((prev) => (prev === link.id ? null : prev));
      setCopiedLinkId(link.id);
      setTimeout(() => setCopiedLinkId((prev) => (prev === link.id ? null : prev)), 2000);
    } else {
      // Both the Clipboard API and the execCommand fallback failed -- say
      // so instead of the button quietly doing nothing.
      setCopyFailedLinkId(link.id);
      setTimeout(() => setCopyFailedLinkId((prev) => (prev === link.id ? null : prev)), 4000);
    }
  };

  const handleRequestSignature = async (documentId: string) => {
    setSignatureRequestError(null);
    if (!signerNameDraft.trim() || !signerEmailDraft.trim()) {
      setSignatureRequestError("Enter the signer's name and email.");
      return;
    }
    const extraIncomplete = extraSignersDraft.findIndex((x) => !x.name.trim() || !x.email.trim());
    if (extraIncomplete >= 0) {
      setSignatureRequestError(`Enter a name and email for signer ${extraIncomplete + 2}, or remove them.`);
      return;
    }
    if (copyEnabledDraft && !copyRecipientsDraft.some((r) => r.email.trim())) {
      setSignatureRequestError('Add at least one email to send the signed copy to, or untick that option.');
      return;
    }
    try {
      setIsSendingSignatureRequest(true);
      const response = await authFetch('/api/signing-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId,
          ...(extraSignersDraft.length > 0
            ? {
                signers: [
                  { name: signerNameDraft.trim(), email: signerEmailDraft.trim() },
                  ...extraSignersDraft.map((x) => ({ name: x.name.trim(), email: x.email.trim() })),
                ],
              }
            : { signerName: signerNameDraft.trim(), signerEmail: signerEmailDraft.trim() }),
          ...(fieldsDraft.length > 0 ? { fields: fieldsDraft } : {}),
          ...(copyEnabledDraft
            ? {
                sendCopyTo: copyRecipientsDraft.filter((r) => r.email.trim()),
                copySubject: copySubjectDraft,
                copyMessage: copyMessageDraft,
              }
            : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to send signature request');
      setSigningRequests((prev) => [...(Array.isArray(data.requests) ? [...data.requests].reverse() : [data]), ...prev]);
      setRequestingSignatureDocId(null);
      setSignerNameDraft('');
      setSignerEmailDraft('');
      setFieldsDraft([]);
      setExtraSignersDraft([]);
      setCopyEnabledDraft(false);
      setCopyRecipientsDraft([]);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setSignatureRequestError(error instanceof Error ? error.message : 'Failed to send signature request');
    } finally {
      setIsSendingSignatureRequest(false);
    }
  };

  const [voidingSigningRequestId, setVoidingSigningRequestId] = useState<string | null>(null);
  const handleVoidSigningRequest = async (signingRequestId: string) => {
    if (!confirm('Void this signature request? The link will stop working and you can send a new one.')) return;
    try {
      setVoidingSigningRequestId(signingRequestId);
      const response = await authFetch(`/api/signing-requests/${signingRequestId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'void' }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to void signing request');
      setSigningRequests((prev) =>
        prev.map((r) => (r.id === signingRequestId ? { ...r, status: 'voided' } : r))
      );
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      alert(error instanceof Error ? error.message : 'Failed to void signing request');
    } finally {
      setVoidingSigningRequestId(null);
    }
  };

  const fetchOwnerData = async () => {
    const res = await authFetch(`/api/oversight/deals/${resolvedParams.id}/view`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not load this deal');
    setTransaction(data.transaction);
    setTasks(data.tasks);
    setDocuments(Array.isArray(data.documents) ? data.documents : []);
    setDocumentsLocked(data.documentsLocked === true);
    setContacts(Array.isArray(data.contacts) ? data.contacts : []);
    setDraftContacts([]);
    setOwnerKeyDates(data.keyDates ?? []);
    setAgentName(data.agent?.name || 'Agent');
  };

  const fetchData = async () => {
    try {
      if (ownerView) {
        await fetchOwnerData();
        return;
      }
      const [txRes, tasksRes, agentsRes, docsRes, invoicesRes, contactsRes] = await Promise.all([
        authFetch('/api/transactions'),
        authFetch(`/api/tasks?transactionId=${resolvedParams.id}`),
        authFetch('/api/agents'),
        authFetch(`/api/documents?transactionId=${resolvedParams.id}`),
        authFetch(`/api/invoices?transactionId=${resolvedParams.id}`),
        authFetch(`/api/transactions/${resolvedParams.id}/contacts`),
      ]);

      const txData = await txRes.json();
      const tasksData = await tasksRes.json();
      const agentsData = await agentsRes.json();
      const docsData = await docsRes.json();
      const invoicesData = await invoicesRes.json();
      const contactsData = await contactsRes.json();

      if (!Array.isArray(txData)) {
        throw new Error(`Transactions API error: ${JSON.stringify(txData)}`);
      }
      if (!Array.isArray(tasksData)) {
        throw new Error(`Tasks API error: ${JSON.stringify(tasksData)}`);
      }
      if (!Array.isArray(agentsData)) {
        throw new Error(`Agents API error: ${JSON.stringify(agentsData)}`);
      }

      const tx = txData.find((t: Transaction) => t.id === resolvedParams.id);
      setTransaction(tx || null);
      setTasks(tasksData);
      setDocuments(Array.isArray(docsData) ? docsData : []);
      setInvoice(Array.isArray(invoicesData) && invoicesData.length > 0 ? invoicesData[0] : null);

      const savedContacts = Array.isArray(contactsData) ? contactsData : [];
      setContacts(savedContacts);
      // Always keep at least 3 blank boxes on hand to fill in, regardless
      // of how many are already saved -- "keep adding" is handled
      // separately by the Add button appending more on top of this floor.
      const blankBoxesNeeded = Math.max(0, 3 - savedContacts.length);
      setDraftContacts(Array.from({ length: blankBoxesNeeded }, () => makeDraftContact()));

      setAllAgents(agentsData);

      if (tx) {
        const matchedAgent = agentsData.find((a: Agent) => a.id === tx.agent_id) || tx.shared_agent;
        setAgentName(matchedAgent?.name || 'Unknown');
        setAgent(matchedAgent || null);
      }
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('Error fetching data:', errorMsg);
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  // --- Contacts: draft (unsaved) boxes ---

  const handleDraftContactChange = (draftId: string, field: 'role' | 'name' | 'email' | 'phone', value: string) => {
    setDraftContacts((prev) => prev.map((d) => (d.draftId === draftId ? { ...d, [field]: value } : d)));
  };

  const handleAddDraftContact = () => {
    setDraftContacts((prev) => [...prev, makeDraftContact()]);
  };

  const handleRemoveDraftContact = (draftId: string) => {
    // Never saved, so this is purely local -- no API call.
    setDraftContacts((prev) => prev.filter((d) => d.draftId !== draftId));
  };

  // Fires on blur of any field in a draft box. A still-empty box is left
  // alone (that's the whole point of drafts); one with something typed
  // gets POSTed and promoted into `contacts`, then replaced with a fresh
  // blank draft so there's always a box ready to type into.
  const handleDraftContactBlur = async (draftId: string) => {
    const draft = draftContacts.find((d) => d.draftId === draftId);
    if (!draft) return;
    if (!draft.role.trim() && !draft.name.trim() && !draft.email.trim() && !draft.phone.trim()) return;
    // Defense in depth alongside the container-level onBlur guard: never
    // let a second save for the same draft start while the first is
    // still in flight (the draft isn't removed from state until the
    // POST resolves, so without this a fast double-blur could still
    // slip two requests through).
    if (savingContactId === draftId) return;

    setSavingContactId(draftId);
    try {
      const response = await authFetch(`/api/transactions/${resolvedParams.id}/contacts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: draft.role, name: draft.name, email: draft.email, phone: draft.phone }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result?.error || 'Failed to save contact');
      }
      setContacts((prev) => [...prev, result]);
      setDraftContacts((prev) => prev.filter((d) => d.draftId !== draftId));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error saving contact:', error);
      alert('Failed to save that person. Check console for details.');
    } finally {
      setSavingContactId(null);
    }
  };

  // --- Contacts: saved (persisted) rows ---

  const handleContactChange = (contactId: string, field: 'role' | 'name' | 'email' | 'phone', value: string) => {
    setContacts((prev) => prev.map((c) => (c.id === contactId ? { ...c, [field]: value } : c)));
  };

  const handleContactBlur = async (contactId: string, field: 'role' | 'name' | 'email' | 'phone', value: string) => {
    setSavingContactId(contactId);
    try {
      const response = await authFetch(`/api/transaction-contacts/${contactId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result?.error || 'Failed to update contact');
      }
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating contact:', error);
      alert('Failed to save that change. Check console for details.');
    } finally {
      setSavingContactId(null);
    }
  };

  const handleRemoveContact = async (contactId: string) => {
    const previousContacts = contacts;
    setContacts((prev) => prev.filter((c) => c.id !== contactId));
    try {
      const response = await authFetch(`/api/transaction-contacts/${contactId}`, { method: 'DELETE' });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result?.error || 'Failed to remove contact');
      }
    } catch (error) {
      setContacts(previousContacts);
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error removing contact:', error);
      alert('Failed to remove that person. Check console for details.');
    }
  };

  const handleToggleTask = async (taskId: string) => {
    // Optimistic update so the checkbox responds instantly instead of
    // waiting on the round trip.
    const previousTasks = tasks;
    const previousTransaction = transaction;
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)));

    try {
      const response = await authFetch('/api/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(`Failed to toggle task: ${JSON.stringify(result)}`);
      }

      // Reconcile with the server's view (it may have auto-advanced or
      // rolled back the status) without a full page refetch.
      if (Array.isArray(result.tasks)) {
        setTasks(result.tasks);
      }
      if (result.status) {
        setTransaction((prev) => (prev && prev.status !== result.status ? { ...prev, status: result.status } : prev));
      }
    } catch (error) {
      setTasks(previousTasks);
      setTransaction(previousTransaction);
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error toggling task:', error);
      alert('Failed to toggle task. Check console for details.');
    }
  };

  // Per-task due-date editing -- a small "Edit" affordance next to each
  // task's due date, independent of the account-level due-date workflow
  // (Settings) and whatever checklist template was used. Only one task's
  // editor is open at a time, kept deliberately lightweight (no modal) so
  // the checklist doesn't get crowded.
  const [editingDueDateTaskId, setEditingDueDateTaskId] = useState<string | null>(null);
  const [editingDueDateValue, setEditingDueDateValue] = useState<DueDateSpec>({ mode: 'none' });
  const [isSavingDueDate, setIsSavingDueDate] = useState(false);

  const startEditDueDate = (task: Task) => {
    setEditingDueDateTaskId(task.id);
    setEditingDueDateValue(task.due_date_spec ?? { mode: 'none' });
  };

  const cancelEditDueDate = () => setEditingDueDateTaskId(null);

  const saveDueDate = async (taskId: string) => {
    setIsSavingDueDate(true);
    try {
      const response = await authFetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dueDate: editingDueDateValue }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to update due date');

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, due_date: result.due_date, due_date_spec: result.due_date_spec } : t
        )
      );
      setEditingDueDateTaskId(null);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating due date:', error);
      alert('Failed to update due date. Check console for details.');
    } finally {
      setIsSavingDueDate(false);
    }
  };

  // Per-task "Waiting On" -- who/what is blocking this task (lender,
  // title, buyer, etc.) and since when, independent of due date and
  // completed state. Feeds the cross-transaction "Needs Attention" view.
  const [editingWaitingOnTaskId, setEditingWaitingOnTaskId] = useState<string | null>(null);
  const [editingWaitingOnValue, setEditingWaitingOnValue] = useState('');
  const [isSavingWaitingOn, setIsSavingWaitingOn] = useState(false);

  const startEditWaitingOn = (task: Task) => {
    setEditingWaitingOnTaskId(task.id);
    setEditingWaitingOnValue(task.waiting_on ?? '');
  };

  const cancelEditWaitingOn = () => setEditingWaitingOnTaskId(null);

  // The document that arrived for a step has been looked at. The step itself stays open until the person completes it.
  const markReviewed = async (taskId: string) => {
    try {
      const response = await authFetch(`/api/tasks/${taskId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ needsReview: false }) });
      if (!response.ok) throw new Error('Could not update the step');
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, needs_review: false } : t)));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error marking reviewed:', error);
    }
  };

  const saveWaitingOn = async (taskId: string, valueOverride?: string | null) => {
    const value = (valueOverride !== undefined ? valueOverride ?? '' : editingWaitingOnValue).trim();
    setIsSavingWaitingOn(true);
    try {
      const response = await authFetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ waitingOn: value || null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to update "Waiting on"');

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, waiting_on: result.waiting_on, waiting_on_since: result.waiting_on_since } : t
        )
      );
      setEditingWaitingOnTaskId(null);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating waiting on:', error);
      alert('Failed to update "Waiting on". Check console for details.');
    } finally {
      setIsSavingWaitingOn(false);
    }
  };

  const daysSince = (dateIso: string): number => {
    const start = new Date(`${dateIso}T00:00:00Z`).getTime();
    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return Math.max(0, Math.round((todayUtc - start) / 86400000));
  };

  const handleStatusChange = (newStatus: string) => {
    if (!transaction || newStatus === transaction.status) return;
    if (newStatus === 'Closed') {
      setPromptText('');
      setStatusPrompt({ mode: 'close', target: newStatus });
      return;
    }
    if (closeLocked) {
      setPromptText('');
      setStatusPrompt({ mode: 'reopen', target: newStatus });
      return;
    }
    void applyStatus(newStatus);
  };

  const applyStatus = async (newStatus: string, reopenReason?: string) => {
    if (!transaction || newStatus === transaction.status) return;

    try {
      setIsUpdatingStatus(true);
      const response = await authFetch(`/api/transactions/[id]?id=${transaction.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reopenReason ? { status: newStatus, reopenReason } : { status: newStatus }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => null);
        throw new Error(err?.error || 'Failed to update transaction status');
      }

      const updated = await response.json();
      const { tasks: syncedTasks, ...transactionFields } = updated;
      setTransaction((prev) => ({ ...transactionFields, ...(prev?.shared ? { shared: prev.shared, shared_agent: prev.shared_agent, tc_agent: prev.tc_agent } : {}) }));
      // The checklist may have just been auto-checked/reopened to match —
      // apply the rows the server already computed instead of refetching.
      if (Array.isArray(syncedTasks)) {
        setTasks(syncedTasks);
      }

      if (newStatus === 'Closed') {
        alert(`Transaction marked as closed. You can undo this for ${CLOSE_GRACE_HOURS} hours; after that the file locks. Create an invoice below when you're ready.`);
      }
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating status:', error);
      alert(error instanceof Error && error.message ? error.message : 'Failed to update transaction status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Editing the acceptance/closing anchor dates from the transaction page
  // itself (the only other place they can be set is at creation time, on
  // the New Transaction form). Either date change makes the server
  // recompute every task's due_date -- see PATCH /api/transactions/[id]
  // and lib/dueDates.ts -- so we apply the tasks it hands back the same
  // way handleStatusChange does, instead of refetching.
  const handleDateFieldChange = async (field: 'acceptanceDate' | 'closingDate', value: string) => {
    if (!transaction) return;

    try {
      setSavingDateField(field);
      const response = await authFetch(`/api/transactions/[id]?id=${transaction.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value || null }),
      });

      if (!response.ok) {
        throw new Error('Failed to update date');
      }

      const updated = await response.json();
      const { tasks: updatedTasks, ...transactionFields } = updated;
      setTransaction((prev) => ({ ...transactionFields, ...(prev?.shared ? { shared: prev.shared, shared_agent: prev.shared_agent, tc_agent: prev.tc_agent } : {}) }));
      if (Array.isArray(updatedTasks)) {
        setTasks(updatedTasks);
      }
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating date:', error);
      alert('Failed to update date. Check console for details.');
    } finally {
      setSavingDateField(null);
    }
  };

  const handleStateChange = async (value: string) => {
    if (!transaction) return;
    try {
      setSavingDateField('propertyState');
      const response = await authFetch(`/api/transactions/[id]?id=${transaction.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyState: value || null }),
      });
      if (!response.ok) throw new Error('Failed to update state');
      const updated = await response.json();
      const { tasks: _ignored, ...transactionFields } = updated;
      void _ignored;
      setTransaction((prev) => ({ ...transactionFields, ...(prev?.shared ? { shared: prev.shared, shared_agent: prev.shared_agent, tc_agent: prev.tc_agent } : {}) }));
    } catch (error) {
      console.error('Error updating state:', error);
      alert('Failed to update the state.');
    } finally {
      setSavingDateField(null);
    }
  };

  const handleDealTypeChange = async (value: string) => {
    if (!transaction) return;
    try {
      setSavingDateField('dealType');
      const response = await authFetch(`/api/transactions/[id]?id=${transaction.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealType: value || null }),
      });
      if (!response.ok) throw new Error('Failed to update deal type');
      const updated = await response.json();
      const { tasks: _ignored, ...transactionFields } = updated;
      void _ignored;
      setTransaction((prev) => ({ ...transactionFields, ...(prev?.shared ? { shared: prev.shared, shared_agent: prev.shared_agent, tc_agent: prev.tc_agent } : {}) }));
    } catch (error) {
      console.error('Error updating deal type:', error);
      alert('Failed to update the deal type.');
    } finally {
      setSavingDateField(null);
    }
  };

  const startChangingTemplate = () => {
    setTemplateChangeError(null);
    // Default the picker to the current template if we can find it in the
    // list, otherwise just fall back to the first option (usually Baseline).
    const current = templates.find((t) => t.name === transaction?.checklist_template_name);
    setTemplateSelection(current?.id || templates[0]?.id || '');
    setIsChangingTemplate(true);
  };

  const cancelChangingTemplate = () => {
    setIsChangingTemplate(false);
    setTemplateChangeError(null);
  };

  const handleConfirmTemplateChange = async () => {
    if (!transaction || !templateSelection) return;

    const chosen = templates.find((t) => t.id === templateSelection);
    if (chosen && chosen.name === transaction.checklist_template_name) {
      setTemplateChangeError('This transaction already uses that checklist template.');
      return;
    }

    const ok = window.confirm(
      "Switching checklist templates resets this deal's checklist: every step is unchecked and replaced with the new template's steps, and status goes back to \"Contract Pending\". This can't be undone. Continue?"
    );
    if (!ok) return;

    try {
      setIsSavingTemplateChange(true);
      setTemplateChangeError(null);
      const response = await authFetch(`/api/transactions/${transaction.id}/checklist-template`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: templateSelection }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Failed to switch checklist template');
      }

      const { tasks: newTasks, ...transactionFields } = result;
      setTransaction((prev) => ({ ...transactionFields, ...(prev?.shared ? { shared: prev.shared, shared_agent: prev.shared_agent, tc_agent: prev.tc_agent } : {}) }));
      if (Array.isArray(newTasks)) setTasks(newTasks);
      setIsChangingTemplate(false);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setTemplateChangeError(error instanceof Error ? error.message : 'Failed to switch checklist template');
    } finally {
      setIsSavingTemplateChange(false);
    }
  };

  // Commission % is never entered here -- it's whatever the agent is
  // configured with in Agents settings. This is a single direct action
  // (no form, no controlled text input) so closing a deal doesn't leave a
  // typing field wired up in an already-large page.
  const handleCreateInvoice = () => {
    if (!transaction) return;
    setCreateInvoiceError(null);
    setInvoiceConfirm('create');
  };

  // Closing first (when the deal is still open) runs inside the confirm screen, right before the invoice is made,
  // so cancelling the screen leaves the deal untouched. If closing works but invoicing fails, the deal stays Closed
  // and the plain "Create Invoice" button picks up from there.
  const handleCloseAndCreateInvoice = () => {
    if (!transaction) return;
    setCreateInvoiceError(null);
    setInvoiceConfirm('close');
  };

  const closeDealBeforeInvoice = async () => {
    if (!transaction) return;
    const statusResponse = await authFetch(`/api/transactions/[id]?id=${transaction.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Closed' }),
    });
    if (!statusResponse.ok) throw new Error('Failed to mark the transaction as closed');
    const updatedTransaction = await statusResponse.json();
    const { tasks: syncedTasks, ...transactionFields } = updatedTransaction;
    setTransaction((prev) => ({ ...transactionFields, ...(prev?.shared ? { shared: prev.shared, shared_agent: prev.shared_agent, tc_agent: prev.tc_agent } : {}) }));
    if (Array.isArray(syncedTasks)) setTasks(syncedTasks);
  };

  // Paid is all-or-nothing, same as the dedicated invoice page -- a
  // closing payout isn't something agents pay in installments, so
  // marking paid here always records the full invoiced amount too.
  const handleMarkInvoicePaid = async () => {
    if (!invoice) return;
    try {
      setIsMarkingInvoicePaid(true);
      setMarkInvoicePaidError(null);
      const response = await authFetch('/api/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId: invoice.id,
          paid: true,
          paidAmount: invoice.amount_owed,
        }),
      });
      if (!response.ok) throw new Error('Failed to mark invoice as paid');
      const updated = await response.json();
      setInvoice(updated);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setMarkInvoicePaidError(error instanceof Error ? error.message : 'Failed to mark invoice as paid');
    } finally {
      setIsMarkingInvoicePaid(false);
    }
  };

  const handleMarkInvoiceUnpaid = async () => {
    if (!invoice) return;
    try {
      setIsMarkingInvoicePaid(true);
      setMarkInvoicePaidError(null);
      const response = await authFetch('/api/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceId: invoice.id, paid: false }),
      });
      if (!response.ok) throw new Error('Failed to mark invoice as unpaid');
      const updated = await response.json();
      setInvoice(updated);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setMarkInvoicePaidError(error instanceof Error ? error.message : 'Failed to mark invoice as unpaid');
    } finally {
      setIsMarkingInvoicePaid(false);
    }
  };

  const handleUpload = async (
    file: File,
    taskId: string | null,
    category: string,
    documentType: string,
    requiresSignature: boolean = true
  ) => {
    try {
      setUploadingSlot('upload');
      const formData = new FormData();
      formData.append('file', file);
      formData.append('transactionId', resolvedParams.id);
      formData.append('category', category);
      formData.append('documentType', documentType);
      formData.append('requiresSignature', requiresSignature ? 'true' : 'false');
      formData.append('fromDocuments', 'true');
      if (taskId) formData.append('taskId', taskId);

      const response = await authFetch('/api/documents', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Failed to upload document');
      }

      setDocuments((prev) => [result, ...prev]);
      setShowUploadForm(false);
      setUploadFile(null);
      setUploadStageTaskId('');
      setUploadRequiresSignature(true);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error uploading document:', error);
      alert(error instanceof Error ? error.message : 'Failed to upload document');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleUploadSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;
    handleUpload(uploadFile, uploadStageTaskId || null, uploadCategory, uploadDocType, uploadRequiresSignature);
  };

  // Lets the TC mark a document Signed/Not Signed after it's already been
  // uploaded (e.g. it was signed outside Relay) -- shows/hides the Request
  // Signature button on that document accordingly.
  const [togglingSignedDocId, setTogglingSignedDocId] = useState<string | null>(null);
  const handleToggleSigned = async (docId: string, nextIsSigned: boolean) => {
    try {
      setTogglingSignedDocId(docId);
      const response = await authFetch('/api/documents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: docId, isSigned: nextIsSigned }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Failed to update document');
      }
      setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, is_signed: nextIsSigned } : d)));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating document signed status:', error);
      alert(error instanceof Error ? error.message : 'Failed to update document');
    } finally {
      setTogglingSignedDocId(null);
    }
  };

  // Lets the TC mark a document as not needing a signature at all (a photo,
  // an MLS printout, internal notes) -- when off, the Signed checkbox and
  // Request Signature button are hidden entirely for that document.
  const [togglingRequiresSignatureDocId, setTogglingRequiresSignatureDocId] = useState<string | null>(null);
  const handleToggleRequiresSignature = async (docId: string, nextRequiresSignature: boolean) => {
    try {
      setTogglingRequiresSignatureDocId(docId);
      const response = await authFetch('/api/documents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: docId, requiresSignature: nextRequiresSignature }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Failed to update document');
      }
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, requires_signature: nextRequiresSignature } : d))
      );
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating document signature requirement:', error);
      alert(error instanceof Error ? error.message : 'Failed to update document');
    } finally {
      setTogglingRequiresSignatureDocId(null);
    }
  };

  const handleUploadCategoryChange = (categoryKey: string) => {
    setUploadCategory(categoryKey);
    setUploadDocType(typesForCategory(categoryKey)[0] || '');
  };

  // A per-category "+ Upload" shortcut (see the category headers below) --
  // opens the laptop's native file picker straight away and uploads
  // whatever's chosen directly into that category, with its first
  // document type as the default -- no need to scroll up to the shared
  // form and pick the category from a dropdown. One hidden input is
  // reused across every category; `directUploadCategory` tracks which
  // one the next file picked belongs to.
  const categoryFileInputRef = useRef<HTMLInputElement | null>(null);
  const [directUploadCategory, setDirectUploadCategory] = useState<string | null>(null);
  const triggerDirectUpload = (categoryKey: string) => {
    setDirectUploadCategory(categoryKey);
    if (categoryFileInputRef.current) categoryFileInputRef.current.value = '';
    categoryFileInputRef.current?.click();
  };
  const handleDirectFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const category = directUploadCategory;
    if (!file || !category) {
      setDirectUploadCategory(null);
      return;
    }
    // Left set until the upload settles (rather than cleared right away)
    // so the category's own "+ Upload" button can show "Uploading..." for
    // the one actually in flight.
    const documentType = typesForCategory(category)[0] || DEFAULT_DOCUMENT_TYPE;
    await handleUpload(file, null, category, documentType);
    setDirectUploadCategory(null);
  };

  const toggleCategoryCollapsed = (categoryKey: string) => {
    setCollapsedCategories((prev) => ({ ...prev, [categoryKey]: !prev[categoryKey] }));
  };

  // Moving a document to another category: dragging a row (or an email
  // attachment) onto a category box, or the "Move to…" menu on the row for
  // phones and keyboards. Moving only changes where the file is filed; the
  // file itself and any email it came with are untouched.
  const [movingDocId, setMovingDocId] = useState<string | null>(null);
  const handleMoveDocument = async (docId: string, categoryKey: string) => {
    const current = documents.find((d) => d.id === docId);
    if (!current || (current.category || DEFAULT_CATEGORY_KEY) === categoryKey) return;
    const previous = { category: current.category, document_type: current.document_type };
    // Show the move straight away (the server work behind it takes a moment);
    // it is put back if the server refuses. Same type rule the server applies:
    // keep the type if the new category has it, else use that category's first.
    const keepType = current.document_type && isValidDocumentType(categoryKey, current.document_type);
    const optimisticType = keepType ? current.document_type : typesForCategory(categoryKey)[0] || DEFAULT_DOCUMENT_TYPE;
    setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, category: categoryKey, document_type: optimisticType } : d)));
    setCollapsedCategories((prev) => ({ ...prev, [categoryKey]: false }));
    try {
      setMovingDocId(docId);
      const response = await authFetch('/api/documents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: docId, category: categoryKey }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Failed to move document');
      }
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, category: result.category, document_type: result.document_type } : d))
      );
    } catch (error) {
      setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, ...previous } : d)));
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error moving document:', error);
      alert(error instanceof Error ? error.message : 'Failed to move document');
    } finally {
      setMovingDocId(null);
    }
  };

  // Files dropped from the computer straight onto a category box.
  const handleDropFilesOnCategory = async (files: FileList, categoryKey: string) => {
    const documentType = typesForCategory(categoryKey)[0] || DEFAULT_DOCUMENT_TYPE;
    setDirectUploadCategory(categoryKey);
    for (const file of Array.from(files)) {
      await handleUpload(file, null, categoryKey, documentType);
    }
    setDirectUploadCategory(null);
    setCollapsedCategories((prev) => ({ ...prev, [categoryKey]: false }));
  };

  const handleDeleteEmail = async (emailId: string) => {
    if (
      !confirm(
        'Delete this forwarded email? Any attachments it filed into Documents will be deleted too. This cannot be undone.'
      )
    )
      return;

    try {
      setDeletingEmailId(emailId);
      const response = await authFetch(`/api/email/inbound?id=${emailId}`, { method: 'DELETE' });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to delete email');
      }

      setEmails((prev) => prev.filter((e) => e.id !== emailId));
      setExpandedEmailId((prev) => (prev === emailId ? null : prev));
      // The delete may have removed attachment documents too (see the
      // DELETE handler) -- refetch so the Documents card doesn't keep
      // showing ones that no longer exist.
      fetchData();
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error deleting email:', error);
      alert(error instanceof Error ? error.message : 'Failed to delete email');
    } finally {
      setDeletingEmailId(null);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!confirm('Delete this document? This cannot be undone.')) return;

    try {
      setDeletingDocId(docId);
      const response = await authFetch(`/api/documents?id=${docId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to delete document');
      }

      setDocuments((prev) => prev.filter((d) => d.id !== docId));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error deleting document:', error);
      alert(error instanceof Error ? error.message : 'Failed to delete document');
    } finally {
      setDeletingDocId(null);
    }
  };

  const handleArchive = async () => {
    if (!transaction) return;
    setArchiveBusy(true);
    setArchiveError(null);
    try {
      const response = await authFetch(`/api/transactions/${transaction.id}/archive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: archiveReason, note: archiveNote }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not archive this transaction');
      setTransaction((prev) => (prev ? { ...prev, archived_at: result.archived_at, archive_reason: result.archive_reason, archive_note: result.archive_note } : prev));
      setArchiveOpen(false);
      setArchiveNote('');
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setArchiveError(error instanceof Error ? error.message : 'Could not archive this transaction');
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleRestore = async () => {
    if (!transaction) return;
    setArchiveBusy(true);
    setArchiveError(null);
    try {
      const response = await authFetch(`/api/transactions/${transaction.id}/archive`, { method: 'DELETE' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not restore this transaction');
      setTransaction((prev) => (prev ? { ...prev, archived_at: null, archive_reason: null, archive_note: null } : prev));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setArchiveError(error instanceof Error ? error.message : 'Could not restore this transaction');
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleDeleteTransaction = async () => {
    if (!transaction) return;
    if (
      !confirm(
        'Delete this transaction? This also removes its checklist, uploaded documents, and any invoice generated from it. This cannot be undone.'
      )
    ) {
      return;
    }

    try {
      setIsDeletingTransaction(true);
      const response = await authFetch(`/api/transactions?id=${transaction.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to delete transaction');
      }

      router.push('/dashboard/transactions');
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error deleting transaction:', error);
      alert(error instanceof Error ? error.message : 'Failed to delete transaction');
      setIsDeletingTransaction(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen px-4 py-6 md:px-6 md:py-12">
        <div className="max-w-7xl mx-auto">
          <Link href="/dashboard/transactions" className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 mb-8 transition">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
            </svg>
            Back to Transactions
          </Link>
          <div className="flex items-center justify-center py-24">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full border-4 border-slate-600 border-t-blue-400 animate-spin mx-auto mb-4" />
              <p className="text-slate-400">Loading transaction...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen px-4 py-6 md:px-6 md:py-12">
        <div className="max-w-7xl mx-auto">
          <Link href="/dashboard/transactions" className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 mb-8 transition">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
            </svg>
            Back to Transactions
          </Link>
          <div className="bg-red-900/30 border border-red-700 rounded-lg p-4 md:p-6">
            <h2 className="text-lg font-bold text-red-300 mb-2">Error Loading Transaction</h2>
            <p className="text-red-200 mb-4">{error}</p>
            <p className="text-red-300 text-sm">
              💡 If you see "permission denied", run the Supabase SQL grant statements in your Supabase dashboard.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!transaction) {
    return (
      <div className="min-h-screen px-4 py-6 md:px-6 md:py-12">
        <div className="max-w-7xl mx-auto">
          <Link href="/dashboard/transactions" className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 mb-8 transition">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
            </svg>
            Back to Transactions
          </Link>
          <div className="text-center py-24">
            <h2 className="text-xl font-semibold text-slate-300 mb-2">Transaction not found</h2>
            <p className="text-slate-400">The transaction you're looking for doesn't exist.</p>
          </div>
        </div>
      </div>
    );
  }

  const completedCount = tasks.filter((t) => t.completed).length;
  // For the overdue/due-date labels on the checklist below -- UTC so it
  // matches the UTC-anchored due_date strings computed in lib/dueDates.ts.
  const todayIso = new Date().toISOString().split('T')[0];
  // Most-recent signing request per document -- signingRequests comes
  // back newest-first from the API, so the first match per document_id
  // wins.
  const latestSigningRequestByDocId = new Map<string, SigningRequestItem>();
  for (const req of signingRequests) {
    if (req.document_id && !latestSigningRequestByDocId.has(req.document_id)) {
      latestSigningRequestByDocId.set(req.document_id, req);
    }
  }
  // A multi-signer send is several rows (one per signer, sharing a
  // group_id). Collapse each document's latest group into one summary row
  // so everything below -- badges, void, toggle -- keeps working on a
  // single "request" per document.
  const signerProgressByDocId = new Map<string, { done: number; total: number; nextName: string | null; names: string[] }>();
  for (const [docId, latest] of Array.from(latestSigningRequestByDocId.entries())) {
    if (!latest.group_id) continue;
    const group = signingRequests
      .filter((r) => r.group_id === latest.group_id)
      .sort((a, b) => (a.signing_order ?? 1) - (b.signing_order ?? 1));
    const last = group[group.length - 1];
    const declinedRow = group.find((r) => r.status === 'declined');
    const status: SigningRequestItem['status'] = declinedRow
      ? 'declined'
      : group.some((r) => r.status === 'voided')
        ? 'voided'
        : group.every((r) => r.status === 'signed')
          ? 'signed'
          : 'pending';
    const firstPending = group.find((r) => r.status === 'pending');
    latestSigningRequestByDocId.set(docId, {
      ...last,
      id: firstPending?.id ?? last.id,
      status,
      decline_reason: declinedRow ? `${declinedRow.signer_name}: ${declinedRow.decline_reason || 'declined'}` : last.decline_reason,
    });
    signerProgressByDocId.set(docId, {
      done: group.filter((r) => r.status === 'signed').length,
      total: group.length,
      nextName: firstPending?.signer_name ?? null,
      names: group.map((r) => r.signer_name),
    });
  }
  // Documents that ARE a produced signed PDF (the output of some signing
  // request), as opposed to the original that was sent out -- the
  // original stays its own row even after it's been signed, it just picks
  // up a "✓ Signed" badge (below) rather than moving into this set.
  const signedDocumentIds = new Set(
    signingRequests.filter((r) => r.signed_document_id).map((r) => r.signed_document_id as string)
  );
  const completionPercent = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const taskNameById = tasks.reduce<Record<string, string>>((acc, t) => {
    acc[t.id] = t.name;
    return acc;
  }, {});

  const searchLower = docSearch.trim().toLowerCase();
  const filteredDocuments = searchLower
    ? documents.filter((d) => {
        const stageName = d.task_id ? taskNameById[d.task_id] || '' : '';
        return (
          d.file_name.toLowerCase().includes(searchLower) ||
          (d.document_type || '').toLowerCase().includes(searchLower) ||
          categoryLabel(d.category).toLowerCase().includes(searchLower) ||
          stageName.toLowerCase().includes(searchLower)
        );
      })
    : documents;

  // A per-document row -- badges, the Signed/Not Signed toggle, the
  // Request Signature action, delete, and the inline signer form.
  const renderDocRow = (doc: DocumentItem) => {
    const isPdf = doc.content_type === 'application/pdf' || doc.file_name.toLowerCase().endsWith('.pdf');
    const sigReq = latestSigningRequestByDocId.get(doc.id);
    const signerProgress = signerProgressByDocId.get(doc.id);
    const isSignedOutput = signedDocumentIds.has(doc.id);
    // Once an in-house signing request exists for this document (pending
    // or completed), that flow is the source of truth for its signed
    // status -- the manual Signed/Not Signed toggle only applies before
    // any request has been sent, or after a voided or declined one (both
    // are terminal non-signed states that hand control back to the TC).
    const hasSigningActivity = sigReq?.status === 'pending' || sigReq?.status === 'signed';
    const isToggling = togglingSignedDocId === doc.id;
    const requiresSignature = doc.requires_signature;
    const isTogglingRequiresSignature = togglingRequiresSignatureDocId === doc.id;
    if (ownerView) {
      // The owner can open and download what is there; signing, moving and deleting stay with the agent.
      return (
        <div key={doc.id} className="flex items-center justify-between gap-3 bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-2.5">
          <div className="min-w-0 flex-1">
            {doc.url ? (
              <a href={doc.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 truncate block">
                📄 {doc.file_name}
              </a>
            ) : (
              <span className="text-slate-300 truncate block" title="This agent has turned off file access for their brokerage">📄 {doc.file_name} <span className="text-xs text-slate-500">· file access off</span></span>
            )}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
              <span className="text-xs text-slate-500">{doc.document_type || 'General'}</span>
              {doc.task_id && taskNameById[doc.task_id] && (
                <span className="text-xs px-2 py-0.5 bg-slate-800/70 border border-white/10 rounded-full text-slate-300">{taskNameById[doc.task_id]}</span>
              )}
            </div>
          </div>
          <span className="text-xs text-slate-500 flex-shrink-0">{doc.file_size ? `${(doc.file_size / 1024).toFixed(0)} KB` : ''}</span>
          {requiresSignature && (isSignedOutput || doc.is_signed || sigReq?.status === 'signed') && (
            <span className="text-xs px-2 py-0.5 bg-green-900/30 border border-green-700/50 rounded-full text-green-300 flex-shrink-0">✓ Signed</span>
          )}
        </div>
      );
    }
    return (
      <div key={doc.id}>
        <div
          draggable
          onDragStart={(e) => startDocDrag(e, doc.id)}
          className="flex items-center justify-between gap-3 bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-2.5 cursor-grab active:cursor-grabbing"
        >
          <DragHandle label={`Drag ${doc.file_name} to another category`} />
          <div className="min-w-0 flex-1">
            <a
              href={doc.url || '#'}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              className="text-blue-400 hover:text-blue-300 truncate block"
            >
              📄 {doc.file_name}
            </a>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
              <span className="text-xs text-slate-500">{doc.document_type || 'General'}</span>
              {doc.task_id && taskNameById[doc.task_id] && (
                <span className="text-xs px-2 py-0.5 bg-slate-800/70 border border-white/10 rounded-full text-slate-300">
                  {taskNameById[doc.task_id]}
                </span>
              )}
            </div>
          </div>
          <span className="text-xs text-slate-500 flex-shrink-0">
            {doc.file_size ? `${(doc.file_size / 1024).toFixed(0)} KB` : ''}
          </span>
          {doc.client_visible && (
            <span
              className="text-xs px-2 py-0.5 bg-blue-500/15 border border-blue-400/40 rounded-full text-blue-300 flex-shrink-0"
              title="The agent shared this document with their client"
            >
              Shared with client
            </span>
          )}
          {!requiresSignature && (
            <span className="text-xs px-2 py-0.5 bg-slate-700/60 border border-slate-600 rounded-full text-slate-400 flex-shrink-0">
              No signature needed
            </span>
          )}
          {requiresSignature && isSignedOutput && (
            <span className="text-xs px-2 py-0.5 bg-green-900/30 border border-green-700/50 rounded-full text-green-300 flex-shrink-0">
              ✓ Signed copy
            </span>
          )}
          {requiresSignature && !isSignedOutput && hasSigningActivity && sigReq?.status === 'pending' && (
            <>
              <span className="text-xs px-2 py-0.5 bg-blue-900/30 border border-blue-700/50 rounded-full text-blue-300 flex-shrink-0">
                {signerProgress
                  ? `Signed ${signerProgress.done} of ${signerProgress.total}${signerProgress.nextName ? ` · waiting on ${signerProgress.nextName}` : ''}`
                  : 'Awaiting signature'}
              </span>
              <button
                onClick={() => handleVoidSigningRequest(sigReq.id)}
                disabled={voidingSigningRequestId === sigReq.id}
                className="text-xs px-2 py-1 border border-slate-600 hover:border-red-500 text-slate-400 hover:text-red-300 rounded-lg transition flex-shrink-0 disabled:opacity-50"
                title="Cancel this signature request"
              >
                {voidingSigningRequestId === sigReq.id ? 'Voiding…' : 'Void'}
              </button>
            </>
          )}
          {requiresSignature && !isSignedOutput && hasSigningActivity && sigReq?.status === 'signed' && (
            <span className="text-xs px-2 py-0.5 bg-green-900/30 border border-green-700/50 rounded-full text-green-300 flex-shrink-0">
              ✓ Signed
            </span>
          )}
          {sigReq && (sigReq.distribute_to?.length ?? 0) > 0 && (
            <span
              className={`text-xs px-2 py-0.5 rounded-full border flex-shrink-0 ${
                sigReq.distribution_error
                  ? 'bg-orange-900/30 border-orange-700/50 text-orange-300'
                  : sigReq.distributed_at
                    ? 'bg-green-900/30 border-green-700/50 text-green-300'
                    : 'bg-slate-700/60 border-slate-600 text-slate-300'
              }`}
              title={`Signed copy goes to: ${(sigReq.distribute_to || []).map((r) => (r.title ? `${r.title} (${r.email})` : r.email)).join(', ')}${sigReq.distribution_error ? ` — ${sigReq.distribution_error}` : ''}`}
            >
              {sigReq.distribution_error
                ? 'Some copies failed'
                : sigReq.distributed_at
                  ? `Copies sent (${sigReq.distribute_to?.length})`
                  : sigReq.status === 'pending'
                    ? `Copies after signing (${sigReq.distribute_to?.length})`
                    : ''}
            </span>
          )}
          {requiresSignature && !isSignedOutput && !hasSigningActivity && sigReq?.status === 'declined' && (
            <span
              className="text-xs px-2 py-0.5 bg-orange-900/30 border border-orange-700/50 rounded-full text-orange-300 flex-shrink-0"
              title={sigReq.decline_reason ? `Reason: ${sigReq.decline_reason}` : undefined}
            >
              Signer declined
            </span>
          )}
          {requiresSignature && !isSignedOutput && !hasSigningActivity && sigReq?.status === 'voided' && (
            <span className="text-xs px-2 py-0.5 bg-slate-700 border border-slate-600 rounded-full text-slate-400 flex-shrink-0">
              Request voided
            </span>
          )}
          {requiresSignature && !isSignedOutput && !hasSigningActivity && (
            <label
              className={`flex items-center gap-1.5 text-xs flex-shrink-0 select-none ${
                isToggling ? 'opacity-50' : 'cursor-pointer'
              } ${doc.is_signed ? 'text-green-300 font-medium' : 'text-slate-400'}`}
            >
              <input
                type="checkbox"
                checked={doc.is_signed}
                disabled={isToggling}
                onChange={(e) => handleToggleSigned(doc.id, e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-500 bg-slate-700 text-green-500 focus:ring-0 focus:ring-offset-0 cursor-pointer disabled:cursor-not-allowed"
              />
              Signed
            </label>
          )}
          {requiresSignature && !isSignedOutput && !hasSigningActivity && !doc.is_signed && isPdf && (
            <button
              onClick={() => {
                setRequestingSignatureDocId(doc.id);
                setSignerNameDraft('');
                setSignerEmailDraft('');
                setFieldsDraft([]);
                setExtraSignersDraft([]);
                setSignatureRequestError(null);
              }}
              className="text-xs px-2 py-1 border border-slate-600 hover:border-blue-500 text-slate-300 hover:text-blue-300 rounded-lg transition flex-shrink-0"
            >
              Request Signature
            </button>
          )}
          {!isSignedOutput && !hasSigningActivity && (
            <button
              onClick={() => handleToggleRequiresSignature(doc.id, !requiresSignature)}
              disabled={isTogglingRequiresSignature}
              className="text-xs px-2 py-1 border border-slate-600 hover:border-slate-400 text-slate-500 hover:text-slate-300 rounded-lg transition flex-shrink-0 disabled:opacity-50"
              title={requiresSignature ? 'Mark as not requiring a signature' : 'Mark as requiring a signature'}
            >
              {isTogglingRequiresSignature ? '...' : requiresSignature ? 'No sig needed' : 'Needs sig'}
            </button>
          )}
          <MoveMenu
            disabled={movingDocId === doc.id || closeLocked}
            onMove={(categoryKey) => void handleMoveDocument(doc.id, categoryKey)}
            label={`Move ${doc.file_name} to another category`}
            options={DOCUMENT_CATEGORIES.filter((c) => c.key !== (doc.category || DEFAULT_CATEGORY_KEY)).map((c) => ({ value: c.key, label: c.label }))}
          />
          <button
            onClick={() => handleDeleteDocument(doc.id)}
            disabled={deletingDocId === doc.id || closeLocked}
            className="text-slate-500 hover:text-red-400 text-sm disabled:opacity-50 flex-shrink-0"
            title={closeLocked ? 'Locked: this deal is closed. Reopen it to delete documents.' : 'Delete document'}
          >
            {deletingDocId === doc.id ? '...' : '✕'}
          </button>
        </div>
        {requestingSignatureDocId === doc.id && (
          <div className="mt-2 bg-slate-900/40 border border-slate-600 rounded-lg p-3 space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <input
                type="text"
                value={signerNameDraft}
                onChange={(e) => setSignerNameDraft(e.target.value)}
                placeholder="Signer name"
                className="bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
              <input
                type="email"
                value={signerEmailDraft}
                onChange={(e) => setSignerEmailDraft(e.target.value)}
                placeholder="Signer email"
                className="bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            {extraSignersDraft.map((signer, i) => (
              <div key={i} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2 items-center">
                <input
                  type="text"
                  value={signer.name}
                  onChange={(e) =>
                    setExtraSignersDraft((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
                  }
                  placeholder={`Signer ${i + 2} name`}
                  className="bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="email"
                  value={signer.email}
                  onChange={(e) =>
                    setExtraSignersDraft((prev) => prev.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))
                  }
                  placeholder={`Signer ${i + 2} email`}
                  className="bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const removed = i + 1; // signer index (0 = first signer)
                    setExtraSignersDraft((prev) => prev.filter((_, j) => j !== i));
                    // Drop their spots and shift later signers' spots up one.
                    setFieldsDraft((prev) =>
                      prev.filter((f) => f.signer !== removed).map((f) => (f.signer > removed ? { ...f, signer: f.signer - 1 } : f))
                    );
                  }}
                  className="text-slate-500 hover:text-red-400 text-sm px-1"
                  title="Remove signer"
                >
                  ✕
                </button>
              </div>
            ))}
            {extraSignersDraft.length < 7 && (() => {
              const picks: { email: string; name: string }[] = [];
              if (agent?.email) picks.push({ email: agent.email, name: agent.name });
              for (const c of contacts) {
                if (c.email) picks.push({ email: c.email, name: c.name || '' });
              }
              const taken = new Set(
                [signerEmailDraft, ...extraSignersDraft.map((x) => x.email)].map((e) => e.trim().toLowerCase())
              );
              const available = picks.filter((p) => !taken.has(p.email.toLowerCase()));
              return (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setExtraSignersDraft((prev) => [...prev, { name: '', email: '' }])}
                    className="text-blue-400 hover:text-blue-300"
                  >
                    + Add another signer
                  </button>
                  {available.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        const pick = available[Number(e.target.value)];
                        if (!pick) return;
                        // Fill signer 1 if it's still empty, otherwise add a new row.
                        if (!signerNameDraft.trim() && !signerEmailDraft.trim()) {
                          setSignerNameDraft(pick.name);
                          setSignerEmailDraft(pick.email);
                        } else {
                          setExtraSignersDraft((prev) => [...prev, { name: pick.name, email: pick.email }]);
                        }
                      }}
                      className="bg-slate-800/70 border border-white/10 rounded-xl px-2 py-1 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="">Add from this deal&apos;s contacts…</option>
                      {available.map((p, idx) => (
                        <option key={p.email} value={idx}>
                          {p.name ? `${p.name} (${p.email})` : p.email}
                        </option>
                      ))}
                    </select>
                  )}
                  {extraSignersDraft.length > 0 && (
                    <span className="text-slate-400">
                      They sign in this order. Each person is emailed after the one before them finishes.
                    </span>
                  )}
                </div>
              );
            })()}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPlacerOpen(true)}
                disabled={!doc.url}
                className="px-3 py-1.5 border border-blue-500/60 text-blue-300 hover:bg-blue-500/10 disabled:opacity-50 rounded-lg transition"
              >
                {fieldsDraft.length > 0 ? 'Edit signature spots' : 'Place signature spots'}
              </button>
              <span className="text-slate-400">
                {fieldsDraft.length > 0
                  ? (['signature', 'initials', 'date'] as const)
                      .map((t) => [t, fieldsDraft.filter((f) => f.type === t).length] as const)
                      .filter(([, n]) => n > 0)
                      .map(([t, n]) => `${n} ${FIELD_LABEL[t].toLowerCase()}`)
                      .join(', ') + ' placed on the document'
                  : 'Optional. Without spots, the signature goes on a certificate page at the end.'}
              </span>
            </div>
            {placerOpen && doc.url && (
              <SignatureFieldPlacer
                documentUrl={doc.url}
                fileName={doc.file_name}
                initialFields={fieldsDraft}
                signers={[{ name: signerNameDraft }, ...extraSignersDraft]}
                onSave={(next) => {
                  setFieldsDraft(next);
                  setPlacerOpen(false);
                }}
                onCancel={() => setPlacerOpen(false)}
              />
            )}
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={copyEnabledDraft}
                onChange={(e) => setCopyEnabledDraft(e.target.checked)}
                className="accent-blue-500"
              />
              After it&apos;s signed, email the signed copy to others (lender, title, agent...)
            </label>
            {copyEnabledDraft && (
              <div className="space-y-2 border-l-2 border-slate-600 pl-3">
                {(() => {
                  const quickPicks: { email: string; name: string; title: string }[] = [];
                  if (agent?.email) quickPicks.push({ email: agent.email, name: agent.name, title: 'Agent' });
                  for (const c of contacts) {
                    if (c.email) quickPicks.push({ email: c.email, name: c.name || '', title: c.role || '' });
                  }
                  const selected = new Set(copyRecipientsDraft.map((r) => r.email.trim().toLowerCase()));
                  return (
                    <>
                      {quickPicks.length > 0 && (
                        <div>
                          <p className="text-xs text-slate-400 mb-1">Add from this deal&apos;s contacts:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {quickPicks.map((pick) => {
                              const isOn = selected.has(pick.email.trim().toLowerCase());
                              return (
                                <button
                                  key={pick.email}
                                  type="button"
                                  onClick={() =>
                                    setCopyRecipientsDraft((prev) =>
                                      isOn
                                        ? prev.filter((r) => r.email.trim().toLowerCase() !== pick.email.trim().toLowerCase())
                                        : [...prev, pick]
                                    )
                                  }
                                  className={`text-xs px-2 py-1 rounded-full border transition ${
                                    isOn
                                      ? 'bg-blue-500/20 border-blue-500 text-blue-200'
                                      : 'bg-slate-700/60 border-slate-600 text-slate-300 hover:border-slate-400'
                                  }`}
                                >
                                  {isOn ? '✓ ' : '+ '}
                                  {pick.title ? `${pick.title}: ` : ''}
                                  {pick.name || pick.email}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
                {copyRecipientsDraft.map((r, i) => (
                  <div key={i} className="grid grid-cols-1 md:grid-cols-[1fr_1.4fr_1fr_auto] gap-2 items-center">
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e) =>
                        setCopyRecipientsDraft((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
                      }
                      placeholder="Name"
                      className="bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                    <input
                      type="email"
                      value={r.email}
                      onChange={(e) =>
                        setCopyRecipientsDraft((prev) => prev.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))
                      }
                      placeholder="Email"
                      className="bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={r.title}
                      onChange={(e) =>
                        setCopyRecipientsDraft((prev) => prev.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))
                      }
                      placeholder="Title (e.g. Lender)"
                      className="bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setCopyRecipientsDraft((prev) => prev.filter((_, j) => j !== i))}
                      className="text-slate-500 hover:text-red-400 text-sm px-1"
                      title="Remove"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                {copyRecipientsDraft.length < 10 && (
                  <button
                    type="button"
                    onClick={() => setCopyRecipientsDraft((prev) => [...prev, { email: '', name: '', title: '' }])}
                    className="text-xs text-blue-400 hover:text-blue-300"
                  >
                    + Add someone else
                  </button>
                )}
                <input
                  type="text"
                  value={copySubjectDraft}
                  onChange={(e) => setCopySubjectDraft(e.target.value)}
                  placeholder="Email subject"
                  className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <textarea
                  value={copyMessageDraft}
                  onChange={(e) => setCopyMessageDraft(e.target.value)}
                  rows={5}
                  placeholder="Email message"
                  className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <p className="text-xs text-slate-500">
                  Fills in automatically: {'{{recipient_name}}'}, {'{{recipient_title}}'}, {'{{document}}'}, {'{{property}}'}, {'{{file_number}}'}, {'{{signer}}'}, {'{{signed_date}}'}. Max 10 people. Replies go to you.
                </p>
              </div>
            )}
            {signatureRequestError && (
              <p className="text-xs text-red-400">{signatureRequestError}</p>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => handleRequestSignature(doc.id)}
                disabled={isSendingSignatureRequest}
                className="text-xs px-3 py-1.5 bg-blue-500 hover:bg-blue-400 disabled:opacity-50 text-white font-semibold rounded-lg transition"
              >
                {isSendingSignatureRequest ? 'Sending…' : 'Send for Signature'}
              </button>
              <button
                onClick={() => {
                  setRequestingSignatureDocId(null);
                  setFieldsDraft([]);
                  setExtraSignersDraft([]);
                  setPlacerOpen(false);
                }}
                className="text-xs px-3 py-1.5 border border-slate-600 text-slate-300 hover:text-slate-100 rounded-lg transition"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // One rectangle per document category, with a flat list of its
  // documents (no separate Signed/Not-Signed sections) and a "+ Upload"
  // shortcut that pre-selects this category on the shared upload form.
  const renderDocumentCategories = () => {
    return DOCUMENT_CATEGORIES.map((cat) => {
      const catDocs = filteredDocuments.filter((d) => (d.category || DEFAULT_CATEGORY_KEY) === cat.key);
      if (docSearch && catDocs.length === 0) return null;

      const isCollapsed = collapsedCategories[cat.key];

      return (
        <div
          key={cat.key}
          onDragOver={(e) => {
            if (!isDocDrag(e) && !isFileDrag(e)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = isDocDrag(e) ? 'move' : 'copy';
            // Highlight straight on the element: re-rendering this very large page on every drag event made dragging lag.
            e.currentTarget.classList.add('doc-drop-over');
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) e.currentTarget.classList.remove('doc-drop-over');
          }}
          onDrop={(e) => {
            e.currentTarget.classList.remove('doc-drop-over');
            if (isDocDrag(e)) {
              e.preventDefault();
              const docId = readDocDrag(e);
              if (docId && !ownerView) void handleMoveDocument(docId, cat.key);
            } else if (isFileDrag(e)) {
              e.preventDefault();
              void handleDropFilesOnCategory(e.dataTransfer.files, cat.key);
            }
          }}
          className="border rounded-lg overflow-hidden bg-slate-700/30 border-slate-600"
        >
          <div className="w-full flex items-center gap-2 px-4 py-3 hover:bg-slate-700/50 transition">
            <button
              onClick={() => toggleCategoryCollapsed(cat.key)}
              className="flex-1 flex items-center justify-between text-left min-w-0"
            >
              <span className="font-semibold text-slate-200">{cat.label}</span>
              <span className="flex items-center gap-2 text-xs text-slate-400 ml-3">
                {catDocs.length} document{catDocs.length === 1 ? '' : 's'}
                <svg
                  className={`w-4 h-4 transition-transform ${isCollapsed ? '' : 'rotate-180'}`}
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </span>
            </button>
            {!readOnlyAgent && (
            <button
              onClick={() => triggerDirectUpload(cat.key)}
              disabled={uploadingSlot === 'upload'}
              className="flex-shrink-0 text-xs px-2.5 py-1 border border-slate-600 hover:border-blue-500 text-slate-300 hover:text-blue-300 rounded-lg transition disabled:opacity-50"
            >
              {uploadingSlot === 'upload' && directUploadCategory === cat.key ? 'Uploading…' : '+ Upload'}
            </button>
            )}
          </div>
          {!isCollapsed && (
            <div className="px-4 pb-4 space-y-2">
              {catDocs.length === 0 ? (
                <p className="text-sm text-slate-500">No documents in this category yet.</p>
              ) : (
                catDocs.map((doc) => renderDocRow(doc))
              )}
            </div>
          )}
        </div>
      );
    });
  };

  // The Documents card is rendered in the Overview tab and in the Documents tab, but only one at a time,
  // so its single hidden file picker is never duplicated.
  const documentsCard = (
    <>
        <div className="bg-white/5 border border-white/10 rounded-2xl p-4 md:p-8">
          <input
            ref={categoryFileInputRef}
            type="file"
            accept="application/pdf,image/*,.doc,.docx"
            onChange={handleDirectFileSelected}
            className="hidden"
          />
          <div className="flex flex-wrap items-start justify-between gap-4 mb-2">
            <div className="min-w-[14rem] flex-1">
              <h2 className="text-2xl font-bold text-slate-100 mb-2">Documents</h2>
              {ownerView && documentsLocked && <p className="text-sm text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-lg px-3 py-2 mb-2">This agent has turned off file access for their brokerage, so you can see document names but not open the files.</p>}
              <p className="text-sm text-slate-400">
                Organized by category — a document can optionally be tagged with a checklist stage, but
                doesn&apos;t have to be.
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 flex-shrink-0">
              {templatesOn && !ownerView && (
                <button
                  type="button"
                  onClick={() => setUseTemplate({ mode: 'documents' })}
                  className="px-4 py-2 border border-slate-600 hover:border-blue-500 text-slate-200 hover:text-blue-300 font-semibold rounded-lg text-sm transition"
                  title="Add a letter or one of your own forms from your templates"
                >
                  From a template
                </button>
              )}
              {templatesOn && !ownerView && !readOnlyAgent && (
                <button
                  type="button"
                  onClick={() => setLibraryOpen(true)}
                  className="px-4 py-2 border border-slate-600 hover:border-blue-500 text-slate-200 hover:text-blue-300 font-semibold rounded-lg text-sm transition"
                  title="Pick PDFs from your template library, by state. Each is filed in the right section."
                >
                  Add from Library
                </button>
              )}
              {!readOnlyAgent && (
              <button
                onClick={() => setShowUploadForm((prev) => !prev)}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg text-sm transition"
              >
                {showUploadForm ? 'Cancel' : '+ Upload Document'}
              </button>
              )}
            </div>
          </div>

          {templatesOn && !ownerView && recentTemplates.length > 0 && (
            <div className="mt-4 mb-2">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Recently used templates</p>
              <div className="flex flex-wrap gap-2">
                {recentTemplates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={async () => {
                      // A recently used letter or form goes straight into this deal's Documents.
                      setRecentNote('');
                      try {
                        const result = await addTemplatesToDeal(resolvedParams.id, [t.id], false);
                        setRecentNote(summarizeAdded(result));
                        if (result.added.length > 0) {
                          void fetchData();
                          setRecentKey((k) => k + 1);
                        }
                      } catch (e) {
                        setRecentNote(e instanceof Error ? e.message : 'Could not add that to this deal');
                      }
                    }}
                    className="max-w-full inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-sm text-slate-100 transition"
                    title={t.description || `Add “${t.name}” to this deal`}
                  >
                    <span className="truncate">{t.name}</span>
                    <span className="text-[10px] uppercase tracking-wide text-blue-300 shrink-0">{t.kind === 'form' ? 'Form' : 'Letter'}</span>
                  </button>
                ))}
              </div>
              {recentNote && <p className="text-xs text-slate-300 mt-2" role="status">{recentNote}</p>}
            </div>
          )}

          {showUploadForm && (
            <form
              onSubmit={handleUploadSubmit}
              className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-800/50 border border-slate-600 rounded-lg p-5 my-6"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Category</label>
                <select
                  value={uploadCategory}
                  onChange={(e) => handleUploadCategoryChange(e.target.value)}
                  className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {DOCUMENT_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Document Type</label>
                <select
                  value={uploadDocType}
                  onChange={(e) => setUploadDocType(e.target.value)}
                  className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {typesForCategory(uploadCategory).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Checklist Stage <span className="normal-case text-slate-500">(optional)</span>
                </label>
                <select
                  value={uploadStageTaskId}
                  onChange={(e) => setUploadStageTaskId(e.target.value)}
                  className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  <option value="">None</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">File</label>
                <input
                  type="file"
                  required
                  accept="application/pdf,image/*,.doc,.docx"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full text-sm text-slate-300 file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-slate-600 file:text-slate-200 hover:file:bg-slate-600 file:cursor-pointer"
                />
              </div>

              <div className="md:col-span-2">
                <label className="flex items-center gap-2 text-sm text-slate-300 select-none cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uploadRequiresSignature}
                    onChange={(e) => setUploadRequiresSignature(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-500 bg-slate-700 text-blue-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
                  />
                  This document needs a signature
                  <span className="text-xs text-slate-500">
                    (uncheck for photos, printouts, or anything that won&apos;t be signed)
                  </span>
                </label>
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={uploadingSlot === 'upload' || !uploadFile}
                  className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg text-sm transition disabled:opacity-50"
                >
                  {uploadingSlot === 'upload' ? 'Uploading...' : 'Upload'}
                </button>
              </div>
            </form>
          )}

          <div className="mb-6">
            <input
              type="text"
              value={docSearch}
              onChange={(e) => setDocSearch(e.target.value)}
              placeholder="Search documents by name, type, category, or checklist stage..."
              className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-4 py-2.5 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="space-y-3">
            {renderDocumentCategories()}
            {docSearch && filteredDocuments.length === 0 && (
              <p className="text-sm text-slate-500">No documents match "{docSearch}".</p>
            )}
          </div>
        </div>
    </>
  );

  const incompleteTasks = tasks
    .filter((t) => !t.completed)
    .sort((x, y) => (x.due_date || '9999').localeCompare(y.due_date || '9999'));
  const nextTask = incompleteTasks[0];
  const keyDatesSummary = [
    transaction.acceptance_date ? `Accepted ${formatDisplayDate(transaction.acceptance_date, { month: 'short', day: 'numeric' })}` : null,
    transaction.closing_date ? `Closing ${formatDisplayDate(transaction.closing_date, { month: 'short', day: 'numeric' })}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="min-h-screen px-4 py-6 md:px-8 md:py-12">
      <div className="w-full max-w-7xl mx-auto">
        {/* Back Button */}
        <Link href="/dashboard/transactions" className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 mb-8 transition">
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
          </svg>
          Back to Transactions
        </Link>

        {showAddAgentPerson && transaction && (
          <InvitePersonModal
            role="agent"
            pickOnly
            onClose={() => setShowAddAgentPerson(false)}
            onPick={async (p) => {
              const res = await authFetch(`/api/transactions/${transaction.id}/contacts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role: 'Agent', name: p.name || p.email, email: p.email }),
              });
              const made = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(made.error || 'Could not add the agent');
              setContacts((prev) => [...prev, made]);
            }}
          />
        )}
        {showInviteAgent && transaction && (
          <InvitePersonModal
            role="agent"
            transactionId={transaction.id}
            onClose={() => setShowInviteAgent(false)}
            onInvited={() => void fetchAgentAccess()}
            excludeEmails={[...acceptedAgentUsers.map((a) => a.email), ...agentInvites.map((i) => i.email)]}
          />
        )}
        {showAddCoordinator && (
          <AddCoordinatorModal
            transactionId={resolvedParams.id}
            onClose={() => setShowAddCoordinator(false)}
            onInvited={() => void fetchAgentAccess()}
          />
        )}

        {libraryOpen && (
          <LibraryPicker
            target={{ kind: 'deal', id: resolvedParams.id }}
            dealState={transaction.property_state ?? stateFromAddress(transaction.property_address)}
            onClose={() => setLibraryOpen(false)}
            onAdded={(message) => {
              setRecentNote(message);
              void fetchData();
              setRecentKey((k) => k + 1);
            }}
          />
        )}

        {useTemplate && (
          <UseTemplateModal
            transactionId={resolvedParams.id}
            dealState={transaction.property_state ?? stateFromAddress(transaction.property_address)}
            mode={useTemplate.mode}
            initialTemplate={useTemplate.initial}
            onClose={() => {
              setUseTemplate(null);
              setRecentKey((k) => k + 1);
            }}
            onDocumentAdded={() => {
              void fetchData();
              setRecentKey((k) => k + 1);
            }}
          />
        )}

        {/* Main Card */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-4 md:p-8 mb-8">
          <div className="mb-8">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                {transaction.status === 'Closed' && invoice && (
                  <span className="inline-block px-3 py-1 bg-green-500/20 border border-green-500/50 text-green-300 text-xs font-semibold rounded-full">
                    ✓ Invoice Generated
                  </span>
                )}
              </div>
              <div className="flex flex-col items-end">
                <div className="flex flex-wrap justify-end gap-2">
                  {isAgentAcct && !ownerView && (
                    <button
                      type="button"
                      onClick={() => {
                        setClientFormSignal((n) => n + 1);
                        selectTab('overview');
                        window.setTimeout(() => document.getElementById('client-portal-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
                      }}
                      className="text-sm px-3 py-1.5 border border-slate-600 hover:border-blue-500 text-slate-300 hover:text-blue-300 rounded-lg transition"
                      title="Give your buyer or seller a live progress page and a way to message you"
                    >
                      Add client to portal
                    </button>
                  )}
                  {isAgentAcct && !ownerView && !transaction.shared && (() => {
                    const pending = agentInvites.find((i) => i.status !== 'accepted');
                    if (acceptedAgentUsers.length > 0) {
                      return <span className="text-sm px-3 py-1.5 border border-green-500/40 text-green-300 rounded-lg">Coordinator: {acceptedAgentUsers[0].email} · accepted</span>;
                    }
                    if (pending) {
                      return <span className="text-sm px-3 py-1.5 border border-amber-500/40 text-amber-300 rounded-lg" title="They have not accepted yet">Coordinator invited: {pending.email} · not accepted yet</span>;
                    }
                    return (
                      <button
                        type="button"
                        onClick={() => setShowAddCoordinator(true)}
                        className="text-sm px-3 py-1.5 border border-slate-600 hover:border-blue-500 text-slate-300 hover:text-blue-300 rounded-lg transition"
                      >
                        Add a transaction coordinator
                      </button>
                    );
                  })()}
                  {isFeatureOnClient('templates') && !ownerView && (
                    <button
                      type="button"
                      onClick={() => setUseTemplate({ mode: 'all' })}
                      className="text-sm px-3 py-1.5 border border-slate-600 hover:border-blue-500 text-slate-300 hover:text-blue-300 rounded-lg transition"
                      title="Fill in one of your templates with this deal's details"
                    >
                      Use a template
                    </button>
                  )}
                  {!ownerView && (
                  <button
                    type="button"
                    onClick={handleExportCompliance}
                    disabled={isExportingCompliance}
                    className="text-sm px-3 py-1.5 border border-slate-600 hover:border-blue-500 text-slate-300 hover:text-blue-300 rounded-lg transition disabled:opacity-50"
                    title="Download a timestamped PDF of this deal's documents, messages, and checklist"
                  >
                    {isExportingCompliance ? 'Exporting...' : 'Export Compliance Report'}
                  </button>
                  )}
                </div>
                {complianceExportError && <p className="text-xs text-red-400 mt-1">{complianceExportError}</p>}
              </div>
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-semibold text-slate-100 mb-2 break-words">{transaction.file_number}</h1>
            <p className="text-slate-400 break-words">{transaction.property_address}</p>
            {transaction.limited && (
              <p className="text-sm text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-lg px-3 py-2 mt-2">
                Your trial has ended, so this shared deal is view-only. You can still read it and message the agent; choose a plan in Settings to edit it again.
              </p>
            )}
            {ownerView && (
              <p className="text-sm text-slate-500 mt-1">
                Agent: <span className="text-slate-300">{agentName}</span> · You are viewing this deal as the brokerage owner. You can add documents and handle the commission; everything else is read-only.
              </p>
            )}
          </div>

          <div className={`grid grid-cols-1 ${isAgentAcct ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-4 md:gap-8 pt-6 border-t border-white/10`}>
            {/* Agent: hidden for an agent working their own deal, who is the agent. */}
            {/* On RelayManaged the agent and their profile are in the file card above, so this Relay card is not repeated. */}
            {!isAgentAcct && !isManagedBrand && (
            <>
            {/* Agent */}
            <div data-tour="tx-agent-card">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Agent</p>
              {agent ? (
                <Link
                  href={`/dashboard/agents?agent=${agent.id}`}
                  title="Open this agent's profile"
                  className="group flex items-center gap-3 rounded-lg -mx-2 px-2 py-1 hover:bg-slate-700/50 transition"
                >
                  <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center text-sm font-bold text-white">
                    {agentName[0]}
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg font-semibold text-slate-100 group-hover:text-blue-300 transition">{agentName}</p>
                    <p className="text-xs text-blue-400">View agent profile &rarr;</p>
                  </div>
                </Link>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center text-sm font-bold text-white">
                    {agentName[0]}
                  </div>
                  <p className="text-lg font-semibold text-slate-100">{agentName}</p>
                </div>
              )}
              {/* Whether the agent can open this deal in their portal, always visible under the agent's name. */}
              {!isAgentAcct && (() => {
                if (!agentAccessLoaded) return <p data-tour="tx-portal-status" className="mt-2 text-xs text-slate-500">Checking portal access…</p>;
                const agentEmail = agent?.email?.trim().toLowerCase() || '';
                const hasAccess = !!agentEmail && acceptedAgentUsers.some((a) => a.email.toLowerCase() === agentEmail);
                const invited = !hasAccess && !!agentEmail && agentInvites.some((i) => i.status !== 'accepted' && i.email.toLowerCase() === agentEmail);
                const othersWithAccess = acceptedAgentUsers.filter((a) => a.email.toLowerCase() !== agentEmail).length;
                const state = !agentEmail
                  ? { dot: 'bg-slate-500', text: 'text-slate-400', label: 'No email on file, so no portal access', action: 'Add email' }
                  : hasAccess
                    ? { dot: 'bg-green-500', text: 'text-green-300', label: 'Has portal access', action: '' }
                    : invited
                      ? { dot: 'bg-amber-400', text: 'text-amber-300', label: 'Invited, not accepted yet', action: 'Manage' }
                      : { dot: 'bg-red-400', text: 'text-red-300', label: 'No portal access yet', action: 'Invite' };
                return (
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" data-testid="agent-portal-status" data-tour="tx-portal-status">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${state.dot}`} />
                    <span className={`font-medium ${state.text}`}>{state.label}</span>
                    {hasAccess && othersWithAccess > 0 && (
                      <span className="text-slate-500">+ {othersWithAccess} other{othersWithAccess === 1 ? '' : 's'}</span>
                    )}
                    {state.action && (
                      <button
                        type="button"
                        disabled={isInvitingAgent}
                        onClick={() => {
                          if (!agentEmail) router.push(`/dashboard/agents?agent=${transaction.agent_id}`);
                          else if (state.action === 'Invite') void handleInviteAgent(agentEmail);
                          else showPortalBox();
                        }}
                        className="text-blue-400 hover:text-blue-300 underline underline-offset-2 disabled:opacity-60"
                      >
                        {isInvitingAgent ? 'Sending…' : state.action === 'Invite' ? 'Invite now' : state.action}
                      </button>
                    )}
                    {inviteMessage && <span className="basis-full text-slate-300">{inviteMessage}</span>}
                  </div>
                );
              })()}
            </div>
            </>
            )}

            {/* Purchase Price */}
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Purchase Price</p>
              <p className="text-2xl font-bold text-blue-400">{transaction.purchase_price ? `$${Number(transaction.purchase_price).toLocaleString()}` : '—'}</p>
            </div>

            {/* Status Dropdown */}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Status</p>
              <select
                value={transaction.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                disabled={isUpdatingStatus || locked}
                className="w-full max-w-full truncate bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-50 cursor-pointer"
              >
                {stagesForTaskNames(tasks.map((t) => t.name)).map((status) => (
                  <option key={status} value={status} title={status}>
                    {status.length > 34 ? `${status.slice(0, 33).trimEnd()}…` : status}
                  </option>
                ))}
              </select>
            </div>

          </div>

        </div>

        {transaction.status === 'Closed' && (
          <div role="status" data-testid="deal-closed-banner" className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-5 py-4">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-xl font-bold text-white">✓</span>
            <div className="min-w-0">
              <p className="text-lg font-semibold text-emerald-100">
                {closedNote ? (closedNote.byMe ? 'You closed this deal' : `${closedNote.who} closed this deal`) : 'This deal is closed'}
              </p>
              <p className="text-sm text-emerald-200/80">
                {closedNote?.when ? `Closed ${closedNote.when}. ` : ''}Every checklist step is complete{transaction.closing_date ? ` · closing date ${formatDisplayDate(transaction.closing_date)}` : ''}.
              </p>
            </div>
          </div>
        )}

        {transaction.status === 'Closed' && lockInfo.state !== 'open' && (
          <div data-testid="deal-lock-note" className="mb-4 px-4 py-3 rounded-xl border border-slate-600 bg-slate-800/70 text-sm text-slate-200">
            {lockInfo.state === 'grace'
              ? `Closed by mistake? Change the stage back any time until ${lockInfo.locksAt ? new Date(lockInfo.locksAt).toLocaleString() : ''}. After that this file locks: documents and key dates can no longer be changed or deleted. You can still add documents and notes.`
              : 'This file is locked. Documents and key dates cannot be changed or deleted. You can still add documents and notes. To change the stage, pick another stage and give a reason; it is logged.'}
          </div>
        )}

        {statusPrompt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" data-testid="status-prompt">
            <div className="w-full max-w-md rounded-2xl border border-slate-600 bg-slate-900 p-6 shadow-xl">
              {statusPrompt.mode === 'close' ? (
                <>
                  <h3 className="text-lg font-semibold text-slate-100 mb-2">Mark this deal as closed?</h3>
                  <p className="text-sm text-slate-300 mb-3">
                    You can change it back for {CLOSE_GRACE_HOURS} hours. After that the file locks: documents and key dates can no longer be changed or deleted.
                  </p>
                  <label className="block text-xs text-slate-400 mb-1">Type the property address to confirm{transaction.property_address ? '' : ' (type CLOSE)'}</label>
                  <p className="text-sm text-slate-200 mb-2">{transaction.property_address || 'CLOSE'}</p>
                </>
              ) : (
                <>
                  <h3 className="text-lg font-semibold text-slate-100 mb-2">Reopen this locked deal?</h3>
                  <p className="text-sm text-slate-300 mb-3">The reason is saved in the activity log. The file stays editable until it is closed again.</p>
                  <label className="block text-xs text-slate-400 mb-1">Reason for reopening</label>
                </>
              )}
              <input
                autoFocus
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 mb-4"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setStatusPrompt(null)} className="px-4 py-2 text-sm rounded-lg border border-slate-600 text-slate-200 hover:bg-slate-800">Cancel</button>
                <button
                  type="button"
                  disabled={
                    isUpdatingStatus ||
                    (statusPrompt.mode === 'close'
                      ? promptText.trim().toLowerCase() !== (transaction.property_address || 'CLOSE').trim().toLowerCase()
                      : promptText.trim().length < REOPEN_REASON_MIN)
                  }
                  onClick={() => {
                    const p = statusPrompt;
                    const text = promptText.trim();
                    setStatusPrompt(null);
                    void applyStatus(p.target, p.mode === 'reopen' ? text : undefined);
                  }}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40"
                >
                  {statusPrompt.mode === 'close' ? 'Mark closed' : 'Reopen'}
                </button>
              </div>
            </div>
          </div>
        )}

        {isArchived(transaction) && (
          <div className="mb-4 px-4 py-3 rounded-xl border border-amber-700/60 bg-amber-900/20 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-amber-200">Archived · {archiveLabel(transaction?.archive_reason)}</p>
              <p className="text-xs text-amber-200/80">
                {transaction?.archive_note ? `${transaction.archive_note} · ` : ''}Out of open work, the calendar, reminders and automations. Nothing was deleted.
              </p>
              {archiveError && <p className="text-xs text-red-300 mt-1">{archiveError}</p>}
            </div>
            {!transaction?.shared && !ownerView && (
              <button type="button" onClick={handleRestore} disabled={archiveBusy} className="px-3 py-1.5 text-sm font-semibold rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-600/60 text-amber-100 disabled:opacity-50">
                {archiveBusy ? 'Restoring…' : 'Restore'}
              </button>
            )}
          </div>
        )}

        {canAutomate && transaction?.id && (
          <AutomationBanners alerts={autoAlerts.alerts} scope={{ transactionId: transaction.id }} onChanged={() => void autoAlerts.reload()} onOpenTracker={() => selectTab('automation')} />
        )}

        {/* The brokerage owner sees the commission up top, where they act on it, on every tab. */}
        {!isManagedBrand && ownerView && isFeatureOnClient('brokerage') && transaction?.id && <CommissionBox transactionId={transaction.id} banner />}

        {transaction?.id && !ownerView && !transaction.shared && <HandOffToManaged kind="transaction" fileId={transaction.id} />}
        {transaction?.id && (
          <div className="mb-6"><ManagedFileCard kind="transaction" fileId={transaction.id} canHandOff={(isAgentAcct && !ownerView && !transaction.shared) || Boolean(ownerView)} defaultKeyDate={transaction.closing_date ?? null} address={transaction.property_address ?? null} /></div>
        )}

        {/* Tabs: one focused section at a time instead of one long page.
            Every panel stays mounted (just hidden) so drafts, uploads and
            polling keep their state when you switch tabs. */}
        <div role="tablist" aria-label="Transaction sections" className="flex gap-1 overflow-x-auto mb-8 p-1 bg-white/5 border border-white/10 rounded-2xl">
          {TX_TABS.filter((t) => !(ownerView && t.id === 'messages') && !(t.id === 'automation' && !canAutomate)).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              data-tour={`tx-tab-${t.id}`}
              aria-selected={tab === t.id}
              onClick={() => selectTab(t.id)}
              className={`px-4 md:px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                tab === t.id ? 'bg-blue-500 text-white shadow' : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {t.label}
              {t.id === 'automation' && autoAlerts.count > 0 ? (
                <span className="ml-2 rounded-full bg-amber-400 px-1.5 py-0.5 text-xs font-bold text-slate-900" data-testid="tracker-count" aria-label={`${autoAlerts.count} need a look`}>{autoAlerts.count}</span>
              ) : null}
              {t.id === 'checklist' && tasks.length > 0 ? (
                <span className={`ml-2 text-xs ${tab === t.id ? 'text-blue-100' : 'text-slate-400'}`}>
                  {completedCount}/{tasks.length}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {/* Overview mirrors the agent's page: deal dates and invoice on top, then
            Documents wide on the left with Messages, the checklist and
            Contacts stacked in a narrow column on the right. The other tabs
            keep the full tools. */}
        <div className={tab === 'overview' ? 'space-y-8' : 'hidden'}>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 md:p-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Acceptance / Closing Dates -- editable here, not just at
                creation. Changing either recomputes the checklist's due
                dates on the server (see handleDateFieldChange). */}
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Acceptance Date</p>
              <input
                type="date"
                defaultValue={transaction.acceptance_date ?? ''}
                onBlur={(e) => {
                  if (e.target.value !== (transaction.acceptance_date ?? '')) {
                    handleDateFieldChange('acceptanceDate', e.target.value);
                  }
                }}
                disabled={savingDateField === 'acceptanceDate' || locked || closeLocked}
                className="bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-50"
              />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Target Closing Date</p>
              <input
                type="date"
                defaultValue={transaction.closing_date ?? ''}
                onBlur={(e) => {
                  if (e.target.value !== (transaction.closing_date ?? '')) {
                    handleDateFieldChange('closingDate', e.target.value);
                  }
                }}
                disabled={savingDateField === 'closingDate' || locked || closeLocked}
                className="bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-50"
              />
            </div>
            {!transaction.shared && (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Deal Type</p>
                <select
                  value={transaction.deal_type ?? ''}
                  onChange={(e) => handleDealTypeChange(e.target.value)}
                  disabled={savingDateField === 'dealType' || locked || closeLocked}
                  className="bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-50"
                >
                  <option value="">Not set</option>
                  {[...BUILT_IN_DEAL_TYPES, ...customDealTypes, ...(transaction.deal_type && ![...BUILT_IN_DEAL_TYPES, ...customDealTypes].includes(transaction.deal_type as never) ? [transaction.deal_type] : [])].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 mt-1">Decides which email rules apply to this deal.</p>
              </div>
            )}
            {isFeatureOnClient('templates') && (
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Property State</p>
                <select
                  value={transaction.property_state ?? stateFromAddress(transaction.property_address) ?? ''}
                  onChange={(e) => handleStateChange(e.target.value)}
                  disabled={savingDateField === 'propertyState' || locked}
                  className="bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-slate-100 focus:border-blue-500 focus:outline-none disabled:opacity-50"
                >
                  <option value="">Not set</option>
                  {US_STATES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.name}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 mt-1">Picks which templates are suggested for this deal.</p>
              </div>
            )}
            </div>
          <div className="mt-6">
          <KeyDatesPanel
            transactionId={transaction.id}
            propertyAddress={transaction.property_address}
            closingDate={transaction.closing_date ?? null}
            canEdit={!locked}
            manageCalendar={!ownerView}
            readOnlyDates={ownerView ? ownerKeyDates : undefined}
          />
          </div>
          </div>


          {!isManagedBrand && isAgentAcct && !ownerView && !transaction.shared && <DealCoordinatorInvoices transactionId={transaction.id} />}

          {!isManagedBrand && isAgentAcct && !ownerView && (
          isFeatureOnClient('brokerage') ? (
            <CommissionAndInvoices transactionId={transaction.id} purchasePrice={Number(transaction.purchase_price) || null} dealStatus={transaction.status} hasCoordinator={Boolean(transaction.shared) || acceptedAgentUsers.length > 0} />
          ) : (
          <OverviewSection defaultOpen title="Invoice" summary="Bill a coordinator, client or anyone else">
            <DealInvoicesCard bare transactionId={transaction.id} hasCoordinator={Boolean(transaction.shared) || acceptedAgentUsers.length > 0} />
          </OverviewSection>
          )
          )}

          {!isManagedBrand && !isAgentAcct && (
          <OverviewSection defaultOpen title="Invoice" summary={invoice ? `${invoice.invoice_number} · $${invoice.amount_owed.toLocaleString()} · ${invoice.paid ? 'Paid' : 'Unpaid'}` : 'Not created yet'}>
          {/* Invoice: no longer gated on the deal being manually walked to
              Closed via the checklist -- some TCs don't want to check off
              every item by hand. Once Closed (by either path), the plain
              "Create Invoice" button applies the agent's fee. Before that,
              "Mark as Closed & Create Invoice" does both in one click: it
              closes the transaction (auto-checking the checklist to match,
              same as the Status dropdown) and invoices it right after.
              Never auto-generated on any plan -- always a deliberate
              click either way. */}
          <div className="">
            {invoice ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Invoice</p>
                    <p className="text-slate-100 font-semibold">
                      {invoice.invoice_number} · ${invoice.amount_owed.toLocaleString()} ·{' '}
                      <span className={invoice.paid ? 'text-green-400' : 'text-blue-400'}>
                        {invoice.paid ? 'Paid' : 'Unpaid'}
                      </span>
                    </p>
                    {invoice.paid && invoice.paid_at && (
                      <p className="text-xs text-slate-500 mt-0.5">Paid on {formatDisplayDate(invoice.paid_at)}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {/* Marking paid/unpaid right here saves the click into
                        the dedicated invoice page for the common case --
                        money came in some other way (check, Zelle, cash)
                        and the TC just needs to record it. Not shown once
                        Stripe has already settled it (refunded is a
                        Stripe-only state) -- that stays a read-only record
                        on the invoice page itself. */}
                    {!invoice.refunded &&
                      (invoice.paid ? (
                        <button
                          onClick={handleMarkInvoiceUnpaid}
                          disabled={isMarkingInvoicePaid}
                          className="px-3 py-1.5 border border-slate-600 hover:border-slate-500 text-slate-300 hover:text-slate-100 rounded-lg transition text-sm font-medium disabled:opacity-50"
                        >
                          {isMarkingInvoicePaid ? 'Updating…' : 'Mark as Unpaid'}
                        </button>
                      ) : (
                        <button
                          onClick={handleMarkInvoicePaid}
                          disabled={isMarkingInvoicePaid}
                          className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg transition text-sm font-semibold disabled:opacity-50"
                        >
                          {isMarkingInvoicePaid ? 'Saving…' : 'Mark as Paid'}
                        </button>
                      ))}
                    <Link
                      href={`/dashboard/invoices/${invoice.id}`}
                      className="text-sm font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                    >
                      View invoice →
                    </Link>
                  </div>
                </div>
                {markInvoicePaidError && <p className="text-sm text-red-400">{markInvoicePaidError}</p>}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm text-slate-400">
                      {transaction.status === 'Closed'
                        ? 'No invoice yet for this closed deal.'
                        : "Not using the checklist to track this deal? Close it and invoice the agent in one step."}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Flat fee ${(feeAgent?.flat_fee ?? 0).toLocaleString()}
                      {feeAgent?.commission_percent ? (
                        <> + {feeAgent.commission_percent}% of ${Number(transaction.purchase_price ?? 0).toLocaleString()}</>
                      ) : null}{' '}
                      ={' '}
                      <span className="text-slate-300 font-semibold">
                        $
                        {(
                          (feeAgent?.flat_fee ?? 0) +
                          (transaction.purchase_price * (feeAgent?.commission_percent ?? 0)) / 100
                        ).toLocaleString()}
                      </span>
                      {' — set per-agent in '}
                      <Link href="/dashboard/agents" className="text-blue-400 hover:text-blue-300">
                        Agents
                      </Link>
                      .
                    </p>
                  </div>
                  {transaction.status === 'Closed' ? (
                    <button
                      onClick={handleCreateInvoice}
                      disabled={isCreatingInvoice}
                      className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-lg transition disabled:opacity-50"
                    >
                      {isCreatingInvoice ? 'Creating…' : 'Create Invoice'}
                    </button>
                  ) : (
                    <button
                      onClick={handleCloseAndCreateInvoice}
                      disabled={isClosingAndInvoicing}
                      className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-lg transition disabled:opacity-50 whitespace-nowrap"
                    >
                      {isClosingAndInvoicing ? 'Closing…' : 'Mark as Closed & Create Invoice'}
                    </button>
                  )}
                </div>
                {createInvoiceError && <p className="text-sm text-red-400">{createInvoiceError}</p>}
                {invoiceConfirm && transaction && (
                  <InvoiceConfirmModal
                    target={{
                      kind: 'transaction',
                      agentId: transaction.tc_agent?.id ?? transaction.agent_id,
                      transactionId: transaction.id,
                      purchasePrice: transaction.purchase_price,
                    }}
                    beforeCreate={invoiceConfirm === 'close' ? closeDealBeforeInvoice : undefined}
                    onClose={() => setInvoiceConfirm(null)}
                    onCreated={(created) => {
                      setInvoice(created);
                      setInvoiceConfirm(null);
                    }}
                  />
                )}
              </div>
            )}
          </div>
          </OverviewSection>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8">
            <div className="lg:order-2 lg:self-start flex flex-col gap-8 min-w-0">
              {isAgentAcct && !ownerView && (
                <section id="client-portal-box" className="bg-white/5 border border-white/10 rounded-2xl p-6 [&>div]:mt-0 [&>div]:pt-0 [&>div]:border-t-0">
                  <ClientShareCard
                    transactionId={resolvedParams.id}
                    steps={tasks.map((t) => ({ id: t.id, name: t.name }))}
                    contacts={contacts.map((c) => ({ id: c.id, name: c.name, email: c.email, role: c.role }))}
                    documents={documents.map((d) => ({ id: d.id, name: d.file_name, clientVisible: Boolean(d.client_visible) }))}
                    onDocumentsShared={(ids) => setDocuments((prev) => prev.map((d) => ({ ...d, client_visible: ids.includes(d.id) })))}
                    openFormSignal={clientFormSignal}
                  />
                </section>
              )}
              {!ownerView && (
              <section className="bg-white/5 border border-white/10 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-lg font-bold text-slate-100">{isAgentAcct ? 'Coordinator' : 'Messages'}</h2>
                  <button type="button" onClick={() => selectTab('messages')} className="text-sm text-blue-400 hover:text-blue-300 font-medium transition">
                    Open Messages →
                  </button>
                </div>
                {messages.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    {hasThread
                      ? 'No messages yet.'
                      : isAgentAcct
                        ? 'No coordinator on this deal yet. Invite yours to message them here. Your client messages are right below.'
                        : 'Invite your agent on the Contacts tab to start a conversation.'}
                  </p>
                ) : (
                  <MessagePreview messages={messages} agentName={otherPartyName} selfRole={mySide} limit={4} onAttachmentDragStart={startDocDrag} />
                )}
                {isAgentAcct && !hasThread && !transaction.shared && (
                  <button type="button" onClick={() => setShowAddCoordinator(true)} className="mt-4 px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-lg transition">
                    {pendingCoordinator ? 'Coordinator invited · manage' : 'Invite your coordinator'}
                  </button>
                )}
                {hasThread && (
                  <QuickMessageComposer
                    value={messageDraft}
                    onChange={setMessageDraft}
                    onSend={handleSendMessage}
                    sending={sendingMessage}
                    placeholder={isAgentAcct ? 'Message your coordinator…' : 'Message the agent…'}
                  />
                )}
              </section>

              )}

              {tab === 'overview' && !ownerView && <ClientMessagesPanel transactionId={resolvedParams.id} viewerRole={mySide} />}

              <section className="bg-white/5 border border-white/10 rounded-2xl p-6">
                <div className="flex items-start justify-between gap-3 mb-1">
                  <h2 className="text-lg font-bold text-slate-100">Checklist</h2>
                  <button type="button" onClick={() => selectTab('checklist')} className="text-sm text-blue-400 hover:text-blue-300 font-medium transition">
                    Open checklist →
                  </button>
                </div>
                <p className="text-xs text-slate-500 mb-4">{transaction.checklist_template_name || 'Baseline (default)'}</p>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-slate-400">Progress</span>
                  <span className={`text-xs font-semibold ${transaction.status === 'Closed' ? 'text-emerald-300' : 'text-blue-400'}`}>
                    {transaction.status === 'Closed' ? '✓ Complete' : `${tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0}%`}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-600 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${transaction.status === 'Closed' ? 'bg-emerald-500' : 'bg-blue-500'} transition-all duration-300`}
                    style={{ width: `${tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0}%` }}
                  />
                </div>
                <p className="text-xs text-slate-400 mt-2 mb-4">
                  <span className="font-semibold text-slate-300">{completedCount}</span> of{' '}
                  <span className="font-semibold text-slate-300">{tasks.length}</span> completed
                </p>
                <fieldset disabled={locked} className="space-y-2 min-w-0 border-0 p-0 m-0">
                  {tasks.map((task) => {
                    const todayStr = new Date().toISOString().split('T')[0];
                    return (
                      <div key={task.id} className="px-3 py-2 bg-slate-700/30 border border-slate-600 rounded-lg">
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={task.completed}
                            onChange={() => handleToggleTask(task.id)}
                            aria-label={`Mark "${task.name}" ${task.completed ? 'not done' : 'done'}`}
                            className="w-4 h-4 rounded border-2 border-slate-600 accent-blue-500 cursor-pointer flex-shrink-0"
                          />
                          <span className={`flex-1 text-sm font-medium ${task.completed ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                            {task.name}
                          </span>
                          {!task.completed && task.due_date && (
                            <span className={`text-xs font-medium flex-shrink-0 ${task.due_date < todayStr ? 'text-red-400' : 'text-slate-500'}`}>
                              {task.due_date < todayStr ? 'Overdue ' : 'Due '}
                              {formatDisplayDate(task.due_date, { month: '2-digit', day: '2-digit' })}
                            </span>
                          )}
                        </div>
                        {!task.completed && task.waiting_on && (
                          <div className="mt-1.5 pl-7">
                            <span className="text-xs font-medium text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-full px-2 py-0.5">
                              {'\u23F3'} Waiting on {task.waiting_on}
                              {task.waiting_on_since ? ` \u00b7 ${daysSince(task.waiting_on_since)}d` : ''}
                            </span>
                          </div>
                        )}
                        {!task.completed && task.needs_review && (
                          <div className="mt-1.5 pl-7 flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-sky-300 bg-sky-400/10 border border-sky-400/30 rounded-full px-2 py-0.5">
                              Document received · needs your review
                            </span>
                            {!ownerView && (
                              <button type="button" onClick={() => void markReviewed(task.id)} className="text-xs text-slate-300 hover:text-white underline">
                                Mark reviewed
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </fieldset>
              </section>

              {tab === 'overview' && isFeatureOnClient('brokerage') && transaction?.id && !(isAgentAcct && !ownerView) && !ownerView && <CommissionBox transactionId={transaction.id} />}

              {tab === 'overview' && templatesOn && !ownerView && (
              <DealStateDocs
                dealState={transaction?.property_state ?? stateFromAddress(transaction?.property_address)}
                brokerage={agent?.brokerage ?? null}
                transactionId={resolvedParams.id}
                onAdded={() => { void fetchData(); setRecentKey((k) => k + 1); }}
                onDropFiles={(files) => void handleDropFilesOnCategory(files, 'contract_disclosures')}
              />
            )}

              <section className="bg-white/5 border border-white/10 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold text-slate-100">Contacts</h2>
                  <button type="button" onClick={() => selectTab('people')} className="text-sm text-blue-400 hover:text-blue-300 font-medium transition">
                    Open contacts →
                  </button>
                </div>
                <ul className="divide-y divide-white/10">
                  {agent && (
                    <li className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="text-slate-200">{agentName}</span>
                      <span className="text-slate-500">Agent</span>
                    </li>
                  )}
                  {contacts.filter((c) => c.name || c.email).map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="text-slate-200 truncate">{c.name || c.email}</span>
                      <span className="text-slate-500 shrink-0">{c.role || ''}</span>
                    </li>
                  ))}
                  {!agent && contacts.filter((c) => c.name || c.email).length === 0 && (
                    <li className="py-2.5 text-sm text-slate-500">No contacts yet.</li>
                  )}
                </ul>
              </section>
            </div>

            <div className="lg:order-1 min-w-0">{tab === 'overview' ? documentsCard : null}</div>
          </div>

        {!transaction?.shared && !ownerView && !isArchived(transaction) && (
        <OverviewSection title="Archive this deal">
          <p className="text-sm text-slate-400 mb-4">
            The deal did not close? Archive it instead of deleting it. It leaves your open work, calendar, reminders and automations, and keeps its checklist, documents and messages. You can restore it any time.
          </p>
          {!archiveOpen ? (
            <button type="button" onClick={() => { setArchiveOpen(true); setArchiveError(null); }} className="px-4 py-2 bg-amber-900/30 hover:bg-amber-900/50 border border-amber-700/70 text-amber-200 rounded-xl transition font-medium">
              Archive transaction…
            </button>
          ) : (
            <div className="space-y-3 max-w-md">
              <label className="block text-sm text-slate-300">
                Why is it being archived?
                <select value={archiveReason} onChange={(e) => setArchiveReason(e.target.value as ArchiveReason)} className="mt-1 w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100">
                  {ARCHIVE_REASONS.map((r) => (<option key={r.id} value={r.id}>{r.label}</option>))}
                </select>
              </label>
              <label className="block text-sm text-slate-300">
                Note {archiveReason === 'other' ? '(required)' : '(optional)'}
                <textarea value={archiveNote} onChange={(e) => setArchiveNote(e.target.value)} maxLength={500} rows={2} className="mt-1 w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100" placeholder="For example: buyer's loan was denied" />
              </label>
              {archiveError && <p className="text-sm text-red-300">{archiveError}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={handleArchive} disabled={archiveBusy} className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-semibold disabled:opacity-50">
                  {archiveBusy ? 'Archiving…' : 'Archive'}
                </button>
                <button type="button" onClick={() => setArchiveOpen(false)} disabled={archiveBusy} className="px-4 py-2 border border-slate-600 text-slate-300 rounded-xl hover:bg-white/5">Cancel</button>
              </div>
            </div>
          )}
        </OverviewSection>
        )}

        {!transaction?.shared && !ownerView && (
        <OverviewSection title="Delete this deal" tone="danger">
          <p className="text-sm text-slate-400 mb-5">
            Permanently delete this transaction, its checklist, uploaded documents, and any invoice generated from it.
          </p>
          <button
            onClick={handleDeleteTransaction}
            disabled={isDeletingTransaction}
            className="px-4 py-2 bg-red-900/40 hover:bg-red-900/70 border border-red-800 text-red-300 hover:text-red-100 rounded-xl transition font-medium disabled:opacity-50"
          >
            {isDeletingTransaction ? 'Deleting...' : 'Delete Transaction'}
          </button>
        </OverviewSection>
        )}

        </div>

        <fieldset disabled={locked} className={tab === 'checklist' ? 'min-w-0 border-0 p-0 m-0' : 'hidden'}>
        <div className="bg-white/5 border border-white/10 rounded-2xl p-4 md:p-6">
          <div className="mb-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-100">Checklist</h2>
              <Link
                href="/dashboard/settings#checklist-templates"
                className="text-xs text-blue-400 hover:text-blue-300 transition whitespace-nowrap shrink-0 mt-0.5"
              >
                Manage Templates
              </Link>
            </div>
            {isChangingTemplate ? (
              <div className="mb-4 space-y-2">
                <select
                  value={templateSelection}
                  onChange={(e) => setTemplateSelection(e.target.value)}
                  className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.steps.length} steps)
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleConfirmTemplateChange}
                    disabled={isSavingTemplateChange || !templateSelection}
                    className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition disabled:opacity-50"
                  >
                    {isSavingTemplateChange ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    onClick={cancelChangingTemplate}
                    disabled={isSavingTemplateChange}
                    className="text-xs text-slate-500 hover:text-slate-300 transition disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
                {templateChangeError && <p className="text-xs text-red-400">{templateChangeError}</p>}
              </div>
            ) : (
              <p className="text-xs text-slate-500 mb-4">
                {transaction.checklist_template_name || 'Baseline (default)'}
                {transaction.status !== 'Closed' && templates.length > 1 && (
                  <>
                    {' \u00b7 '}
                    <button
                      onClick={startChangingTemplate}
                      className="text-blue-400 hover:text-blue-300 transition"
                    >
                      Change
                    </button>
                  </>
                )}
              </p>
            )}

            {/* Progress Bar */}
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <div className="flex justify-between items-center mb-1.5">
                  <span className="text-xs font-medium text-slate-400">Progress</span>
                  <span className={`text-xs font-semibold ${transaction.status === 'Closed' ? 'text-emerald-300' : 'text-blue-400'}`}>{transaction.status === 'Closed' ? '✓ Complete' : `${completionPercent}%`}</span>
                </div>
                <div className="w-full h-2 bg-slate-600 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${transaction.status === 'Closed' ? 'bg-emerald-500' : 'bg-blue-500'} transition-all duration-300`}
                    style={{ width: `${completionPercent}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-400 mt-2">
              <span className="font-semibold text-slate-300">{completedCount}</span> of <span className="font-semibold text-slate-300">{tasks.length}</span> completed
            </p>
          </div>

          {/* Tasks List */}
          <div className="space-y-2">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="group px-3 py-2 bg-slate-700/30 border border-slate-600 rounded-lg hover:border-slate-600 transition"
              >
                <div
                  className="flex items-center gap-3 group cursor-pointer"
                  onClick={() => handleToggleTask(task.id)}
                >
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => handleToggleTask(task.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-4 h-4 rounded border-2 border-slate-600 accent-blue-500 cursor-pointer flex-shrink-0"
                  />
                  <span
                    className={`flex-1 text-sm font-medium ${
                      task.completed
                        ? 'line-through text-slate-500'
                        : 'text-slate-200 group-hover:text-slate-100'
                    }`}
                  >
                    {task.name}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEmailTask(task);
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300 font-medium flex-shrink-0 opacity-60 group-hover:opacity-100 transition"
                    title="Open an email for this step"
                  >
                    Email
                  </button>
                  {!task.completed && editingDueDateTaskId !== task.id && (
                    <>
                      {task.due_date ? (
                        <span
                          className={`text-xs font-medium flex-shrink-0 ${
                            task.due_date < todayIso ? 'text-red-400' : 'text-slate-500'
                          }`}
                        >
                          {task.due_date < todayIso ? 'Overdue ' : 'Due '}
                          {formatDisplayDate(task.due_date, { month: '2-digit', day: '2-digit' })}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-600 flex-shrink-0">No due date</span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          startEditDueDate(task);
                        }}
                        className="text-xs text-blue-400 hover:text-blue-300 font-medium flex-shrink-0 opacity-0 group-hover:opacity-100 transition"
                      >
                        Edit
                      </button>
                    </>
                  )}
                </div>

                {editingDueDateTaskId === task.id && (
                  <div
                    className="mt-2 pl-7 flex flex-wrap items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <DueDateControl value={editingDueDateValue} onChange={setEditingDueDateValue} />
                    <button
                      type="button"
                      onClick={() => saveDueDate(task.id)}
                      disabled={isSavingDueDate}
                      className="px-3 py-1.5 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition font-medium disabled:opacity-50"
                    >
                      {isSavingDueDate ? 'Saving...' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditDueDate}
                      disabled={isSavingDueDate}
                      className="px-3 py-1.5 text-xs border border-slate-600 hover:border-slate-500 text-slate-300 rounded-lg transition disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {!task.completed && editingWaitingOnTaskId !== task.id && (
                  <div className="mt-1.5 pl-7 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {task.waiting_on ? (
                      <>
                        <span className="text-xs font-medium text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-full px-2 py-0.5">
                          {'\u23F3'} Waiting on {task.waiting_on}
                          {task.waiting_on_since ? ` \u00b7 ${daysSince(task.waiting_on_since)}d` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditWaitingOn(task)}
                          className="text-xs text-blue-400 hover:text-blue-300 font-medium opacity-0 group-hover:opacity-100 transition"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => saveWaitingOn(task.id, null)}
                          disabled={isSavingWaitingOn}
                          className="text-xs text-slate-500 hover:text-slate-300 font-medium opacity-0 group-hover:opacity-100 transition disabled:opacity-50"
                        >
                          Clear
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEditWaitingOn(task)}
                        className="text-xs text-slate-500 hover:text-slate-300 font-medium opacity-0 group-hover:opacity-100 transition"
                      >
                        + Waiting on...
                      </button>
                    )}
                  </div>
                )}

                {editingWaitingOnTaskId === task.id && (
                  <div
                    className="mt-1.5 pl-7 flex flex-wrap items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={editingWaitingOnValue}
                      onChange={(e) => setEditingWaitingOnValue(e.target.value)}
                      placeholder="e.g. Lender, Title, Buyer"
                      autoFocus
                      className="flex-1 min-w-[140px] bg-slate-800/70 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                    {['Lender', 'Title', 'Buyer', 'Seller', 'Inspector'].map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => setEditingWaitingOnValue(suggestion)}
                        className="text-xs px-2 py-1 border border-slate-600 hover:border-slate-500 text-slate-400 hover:text-slate-200 rounded-lg transition"
                      >
                        {suggestion}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => saveWaitingOn(task.id)}
                      disabled={isSavingWaitingOn}
                      className="px-3 py-1.5 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition font-medium disabled:opacity-50"
                    >
                      {isSavingWaitingOn ? 'Saving...' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditWaitingOn}
                      disabled={isSavingWaitingOn}
                      className="px-3 py-1.5 text-xs border border-slate-600 hover:border-slate-500 text-slate-300 rounded-lg transition disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        </fieldset>

        <div className={tab === 'documents' ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start' : 'hidden'}>
        {/* Documents card: shared with the Overview tab (see documentsCard). */}
        {tab === 'documents' ? documentsCard : null}
          <div className="space-y-6 min-w-0">
            {!ownerView && (
            <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-bold text-slate-100">Messages</h2>
                <button type="button" onClick={() => selectTab('messages')} className="text-sm text-blue-400 hover:text-blue-300 font-medium transition">
                  Open →
                </button>
              </div>
              {messages.length === 0 ? (
                <p className="text-sm text-slate-500">No messages yet.</p>
              ) : (
                <MessagePreview messages={messages} agentName={otherPartyName} selfRole={mySide} limit={4} onAttachmentDragStart={startDocDrag} />
              )}
              {hasThread && (
                  <QuickMessageComposer
                    value={messageDraft}
                    onChange={setMessageDraft}
                    onSend={handleSendMessage}
                    sending={sendingMessage}
                    placeholder={isAgentAcct ? 'Message your coordinator…' : 'Message the agent…'}
                  />
                )}
            </div>
            )}
            {tab === 'documents' && templatesOn && !ownerView && (
              <DealStateDocs
                dealState={transaction?.property_state ?? stateFromAddress(transaction?.property_address)}
                brokerage={agent?.brokerage ?? null}
                transactionId={resolvedParams.id}
                onAdded={() => { void fetchData(); setRecentKey((k) => k + 1); }}
                onDropFiles={(files) => void handleDropFilesOnCategory(files, 'contract_disclosures')}
              />
            )}
        {/* Communication -- emails forwarded/CC'd to this transaction's
              own inbound address land here (see src/app/api/email/inbound/
              route.ts). Deliberately placed at the very bottom of the page,
              below everything else and its own full-width section rather
              than living in the primary right-hand column -- this is an
              optional, low-priority tool (manual CC/forward, not automatic
              capture), not something every TC is funneled into using.
              Hidden entirely (not just the address) until
              NEXT_PUBLIC_INBOUND_EMAIL_DOMAIN is actually set -- no TC
              should ever see a backend setup/env-var message; it either
              works or it isn't there yet. */}
          {inboundDomain && !ownerView && (
            <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
              <h2 className="text-lg font-bold text-slate-100 mb-1">Communication</h2>
              <p className="text-xs text-slate-400 mb-3">
                Forward or CC emails about this deal here and they&apos;ll show up below — no need to change how you
                already send email.
              </p>

              <div className={`flex items-center gap-2 ${inboundCopyFailed ? 'mb-1' : 'mb-4'}`}>
                <code className="flex-1 min-w-0 truncate bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-blue-300">
                  {inboundAddress}
                </code>
                <button
                  type="button"
                  onClick={handleCopyInboundAddress}
                  className="flex-shrink-0 px-3 py-2 text-xs border border-slate-600 hover:border-slate-500 text-slate-300 rounded-lg transition"
                >
                  {copiedInboundAddress ? 'Copied!' : 'Copy'}
                </button>
              </div>
              {inboundCopyFailed && (
                <p className="text-xs text-amber-400 mb-3">
                  Couldn&apos;t copy automatically — select the address above and copy it manually.
                </p>
              )}

              {emails.length === 0 ? (
                <p className="text-xs text-slate-500">No emails forwarded to this deal yet.</p>
              ) : (
                <div className="space-y-2">
                  {emails.map((email) => {
                    const isExpanded = expandedEmailId === email.id;
                    const attachmentCount = email.attachments.length;
                    return (
                      <div
                        key={email.id}
                        className="bg-slate-700/30 border border-slate-600 rounded-lg overflow-hidden"
                      >
                        <div className="flex items-stretch">
                        <button
                          type="button"
                          onClick={() => setExpandedEmailId(isExpanded ? null : email.id)}
                          className="flex-1 min-w-0 text-left px-3 py-2 hover:bg-slate-700/50 transition"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-slate-200 truncate">
                              {email.subject || '(no subject)'}
                            </p>
                            <span className="text-xs text-slate-500 flex-shrink-0 whitespace-nowrap">
                              {formatDisplayDate(email.received_at.slice(0, 10), { month: '2-digit', day: '2-digit' })}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <p className="text-xs text-slate-400 truncate">{email.from_name || email.from_email}</p>
                            {attachmentCount > 0 && (
                              <span className="text-xs text-slate-500 flex-shrink-0">📎 {attachmentCount}</span>
                            )}
                          </div>
                          {!isExpanded && email.body_text && (
                            <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">{email.body_text}</p>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEmail(email.id)}
                          disabled={deletingEmailId === email.id}
                          className="flex-shrink-0 px-3 text-xs text-slate-500 hover:text-red-400 hover:bg-slate-700/50 border-l border-slate-600 transition disabled:opacity-50"
                          title="Delete this forwarded email"
                          aria-label="Delete this forwarded email"
                        >
                          {deletingEmailId === email.id ? 'Deleting…' : 'Delete'}
                        </button>
                        </div>

                        {isExpanded && (
                          <div className="px-3 pb-3 border-t border-slate-600">
                            <p className="text-xs text-slate-500 mt-2 mb-2">
                              From{' '}
                              {email.from_name ? `${email.from_name} <${email.from_email}>` : email.from_email} ·{' '}
                              {new Date(email.received_at).toLocaleString()}
                            </p>

                            {email.body_html ? (
                              <div
                                className="email-body text-xs"
                                // Sanitized server-side on every read (see
                                // GET /api/email/inbound, src/lib/emailHtml.ts)
                                // before it ever reaches this component --
                                // this inbound address is unauthenticated, so
                                // the HTML here is attacker-controlled by
                                // default.
                                dangerouslySetInnerHTML={{ __html: email.body_html }}
                              />
                            ) : email.body_text ? (
                              <p className="text-xs text-slate-300 whitespace-pre-wrap">{email.body_text}</p>
                            ) : (
                              <p className="text-xs text-slate-500">No readable content in this email.</p>
                            )}

                            {attachmentCount > 0 && (
                              <div className="mt-3 space-y-1.5">
                                {email.attachments.map((att) => (
                                  <div
                                    key={att.id}
                                    draggable
                                    onDragStart={(e) => startDocDrag(e, att.id)}
                                    title="Drag onto a Documents category to file it there"
                                    className="flex items-center gap-3 bg-slate-800/50 border border-slate-600 rounded-lg px-3 py-2 hover:border-slate-500 transition cursor-grab active:cursor-grabbing"
                                  >
                                    <DragHandle label={`Drag ${att.fileName} to a Documents category`} />
                                    <a
                                      href={att.url || '#'}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      draggable={false}
                                      className="min-w-0 flex-1 flex items-center justify-between gap-3"
                                    >
                                      <span className="text-blue-400 hover:text-blue-300 truncate text-xs">📄 {att.fileName}</span>
                                      <span className="text-xs text-slate-500 flex-shrink-0">
                                        {att.fileSize ? `${(att.fileSize / 1024).toFixed(0)} KB` : ''}
                                      </span>
                                    </a>
                                    <MoveMenu
                                      onMove={(categoryKey) => void handleMoveDocument(att.id, categoryKey)}
                                      label={`Move ${att.fileName} to a Documents category`}
                                      options={DOCUMENT_CATEGORIES.filter((c) => c.key !== (documents.find((d) => d.id === att.id)?.category || DEFAULT_CATEGORY_KEY)).map((c) => ({ value: c.key, label: c.label }))}
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          </div>
        </div>

        <div className={tab === 'messages' && !ownerView ? '' : 'hidden'}>
        {/* Messages: compact preview of the latest message plus a link to
            the full-page DM-style portal (dashboard/transactions/[id]/
            messages/page.tsx) -- larger bubbles, an avatar + name on every
            message, read/reply in a dedicated view instead of this narrow
            column. See fetchMessages/messages state above, still used here
            to drive the preview and the unread-feeling "latest line". */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-4 md:p-6 flex flex-col h-[34rem]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-100">{isAgentAcct ? 'Coordinator' : 'Messages'}</h2>
            {hasThread && (
              <Link
                href={`/dashboard/transactions/${resolvedParams.id}/messages`}
                className="text-sm text-blue-400 hover:text-blue-300 font-medium transition"
              >
                Open Messages →
              </Link>
            )}
          </div>
          {!hasThread ? (
            isAgentAcct ? (
              <div className="text-sm text-slate-400">
                {pendingCoordinator ? (
                  <>
                    <CoordinatorStatus accepted={null} pending={{ email: pendingCoordinator.email, createdAt: pendingCoordinator.created_at }} onResend={() => void handleResendCoordinator(pendingCoordinator.email)} resending={resendingCoordinator} resendNote={resendNote} />
                    <p className="mt-3">Your client conversations are below.</p>
                  </>
                ) : (
                  <p className="mb-3">No coordinator on this deal yet. Add one to message them here. Your client conversations are below.</p>
                )}
                {!transaction.shared && !pendingCoordinator && (
                  <button type="button" onClick={() => setShowAddCoordinator(true)} className="px-3 py-1.5 border border-slate-600 hover:border-blue-500 text-slate-300 hover:text-blue-300 rounded-lg transition">
                    Add a transaction coordinator
                  </button>
                )}
              </div>
            ) : (
              <p className="text-slate-500 text-sm">
                Invite an agent on the Contacts tab to start a conversation here -- it stays on this deal instead of your
                regular inbox.
              </p>
            )
          ) : (
            <>
              {isAgentAcct && acceptedAgentUsers.length > 0 && (
                <div className="mb-3">
                  <CoordinatorStatus accepted={acceptedAgentUsers[0]} pending={null} compact />
                </div>
              )}
              <div ref={chatListRef} className="flex-1 overflow-y-auto mb-4 pr-1">
                {messages.length === 0 && <p className="text-slate-500 text-sm">No messages yet -- say hello.</p>}
                <ChatBubbles lines={chatLines} />
              </div>
              <input
                ref={messageFileInputRef}
                type="file"
                accept="application/pdf,image/*,.doc,.docx"
                className="hidden"
                onChange={handleAttachFileSelected}
              />
              {attachError && <p className="text-xs text-red-400 mb-2">{attachError}</p>}
              {pendingAttachment && (
                <div className="flex items-center gap-2 mb-2 text-xs text-slate-300 bg-white/5 border border-white/10 rounded-2xl px-2.5 py-1.5">
                  <span className="truncate flex-1">📎 {pendingAttachment.fileName}</span>
                  <button
                    type="button"
                    onClick={() => setPendingAttachment(null)}
                    className="text-slate-500 hover:text-red-400 transition flex-shrink-0"
                  >
                    ✕
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => messageFileInputRef.current?.click()}
                  disabled={isAttachingFile}
                  title="Attach a file"
                  className="px-3 py-2 bg-slate-600 hover:bg-slate-500 border border-slate-600 text-slate-200 rounded-lg transition disabled:opacity-50 flex-shrink-0"
                >
                  {isAttachingFile ? '…' : '📎'}
                </button>
                <input
                  type="text"
                  value={messageDraft}
                  onChange={(e) => setMessageDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={isAgentAcct ? 'Message your coordinator…' : 'Message the agent…'}
                  className="flex-1 bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:border-blue-500 focus:outline-none"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={sendingMessage || (!messageDraft.trim() && !pendingAttachment)}
                  className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-lg transition disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </>
          )}
        </div>
        <div className="mt-6">
          {tab === 'messages' && !ownerView && <ClientMessagesPanel transactionId={resolvedParams.id} viewerRole={mySide} />}
        </div>
        </div>

        {tab === 'automation' && canAutomate && transaction?.id && (
          <div className="max-w-3xl">
            <AutomationTab transactionId={transaction.id} />
          </div>
        )}

        <fieldset disabled={ownerView} className={tab === 'people' ? 'space-y-8 min-w-0 border-0 p-0 m-0' : 'hidden'}>
        {/* Contacts: the agent (read-only, from the agents record)
            plus any other parties for this deal, typed in by hand. Sits
            directly under the Checklist card via the shared wrapper above. */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-4 md:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-bold text-slate-100">Contacts</h2>
            <ContactPicker
              existingEmails={contacts.map((c) => c.email)}
              onPick={async (c) => {
                const response = await authFetch(`/api/transactions/${resolvedParams.id}/contacts`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(c),
                });
                const result = await response.json();
                if (!response.ok) throw new Error(result?.error || 'Failed to add');
                setContacts((prev) => [...prev, result]);
              }}
            />
          </div>

          <div className="space-y-4">
            {!isAgentAcct && (
            <>
            {/* Agent row -- read-only here; edit via the Agents page. */}
            <div className="px-3 py-2 bg-slate-700/30 border border-slate-600 rounded-lg">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-blue-400">Agent</span>
                <Link
                  href="/dashboard/agents"
                  className="text-xs text-slate-500 hover:text-slate-300 transition"
                >
                  Edit
                </Link>
              </div>
              <p className="text-sm font-medium text-slate-200 mt-1">{agentName || 'Unknown'}</p>
              <p className="text-xs text-slate-400 mt-0.5">{agent?.email || 'No email on file'}</p>
              <p className="text-xs text-slate-400">{agent?.phone || 'No phone on file'}</p>
            </div>
            </>
            )}

            {/* Saved parties -- a compact read-only card (matching the
                Agent row above) until "Edit" is clicked. */}
            {contacts.map((contact) =>
              editingContactId === contact.id ? (
                <div
                  key={contact.id}
                  className="px-3 py-2 bg-slate-700/30 border border-slate-600 rounded-lg space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={contact.role || ''}
                      onChange={(e) => handleContactChange(contact.id, 'role', e.target.value)}
                      onBlur={(e) => handleContactBlur(contact.id, 'role', e.target.value)}
                      placeholder="Role (e.g. Buyer)"
                      className="flex-1 bg-slate-800/70 border border-white/10 rounded-lg px-2 py-1 text-xs font-semibold text-blue-300 placeholder:text-slate-500 placeholder:font-normal focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setEditingContactId(null)}
                      className="text-xs text-blue-400 hover:text-blue-300 font-medium flex-shrink-0"
                    >
                      Done
                    </button>
                  </div>
                  <input
                    type="text"
                    value={contact.name || ''}
                    onChange={(e) => handleContactChange(contact.id, 'name', e.target.value)}
                    onBlur={(e) => handleContactBlur(contact.id, 'name', e.target.value)}
                    placeholder="Name or company"
                    className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="email"
                    value={contact.email || ''}
                    onChange={(e) => handleContactChange(contact.id, 'email', formatEmailInput(e.target.value))}
                    onBlur={(e) => handleContactBlur(contact.id, 'email', e.target.value)}
                    placeholder="Email"
                    className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="tel"
                    inputMode="tel"
                    value={contact.phone || ''}
                    onChange={(e) => handleContactChange(contact.id, 'phone', formatPhoneInput(e.target.value))}
                    onBlur={(e) => handleContactBlur(contact.id, 'phone', e.target.value)}
                    placeholder="Phone"
                    className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <div className="flex items-center justify-between">
                    {savingContactId === contact.id ? (
                      <p className="text-[11px] text-slate-500">Saving...</p>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveContact(contact.id)}
                      className="text-xs text-slate-500 hover:text-red-400 transition flex-shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  key={contact.id}
                  className="px-3 py-2 bg-slate-700/30 border border-slate-600 rounded-lg"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-blue-400">{contact.role || 'Contact'}</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setEditingContactId(contact.id)}
                        className="text-xs text-slate-500 hover:text-slate-300 transition"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveContact(contact.id)}
                        className="text-xs text-slate-500 hover:text-red-400 transition"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <p className="text-sm font-medium text-slate-200 mt-1">{contact.name || 'Unnamed'}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{contact.email || 'No email on file'}</p>
                  <p className="text-xs text-slate-400">{contact.phone || 'No phone on file'}</p>
                </div>
              )
            )}

            {/* Blank boxes -- become real rows once something's typed in. */}
            {draftContacts.map((draft) => (
              <div
                key={draft.draftId}
                className="px-3 py-2 bg-slate-700/20 border border-dashed border-slate-600 rounded-lg space-y-1.5"
                onBlur={(e) => {
                  // Commit once, when focus leaves the whole draft box --
                  // not on every individual field's blur. relatedTarget is
                  // the element about to gain focus; if it's still inside
                  // this box (the user just tabbed to the next field in
                  // the same draft), there's nothing to save yet. Firing
                  // per-field used to POST a separate, incomplete contact
                  // for every tab stop and silently drop whichever field
                  // was typed last (see handleDraftContactBlur).
                  if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
                  handleDraftContactBlur(draft.draftId);
                }}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draft.role}
                    onChange={(e) => handleDraftContactChange(draft.draftId, 'role', e.target.value)}
                    placeholder="Role (e.g. Buyer)"
                    className="flex-1 bg-slate-800/70 border border-white/10 rounded-lg px-2 py-1 text-xs font-semibold text-blue-300 placeholder:text-slate-500 placeholder:font-normal focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveDraftContact(draft.draftId)}
                    className="text-xs text-slate-500 hover:text-red-400 transition flex-shrink-0"
                  >
                    Remove
                  </button>
                </div>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => handleDraftContactChange(draft.draftId, 'name', e.target.value)}
                  placeholder="Name or company"
                  className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => handleDraftContactChange(draft.draftId, 'email', formatEmailInput(e.target.value))}
                  placeholder="Email"
                  className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="tel"
                  inputMode="tel"
                  value={draft.phone}
                  onChange={(e) => handleDraftContactChange(draft.draftId, 'phone', formatPhoneInput(e.target.value))}
                  placeholder="Phone"
                  className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
                {savingContactId === draft.draftId && (
                  <p className="text-[11px] text-slate-500">Saving...</p>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddDraftContact}
            className="mt-3 text-xs text-blue-400 hover:text-blue-300 font-medium transition"
          >
            + Add another
          </button>
        </div>


          {/* On RelayManaged an agent gets a coordinator through the managed hand-off, not by inviting one here. */}
          {!transaction.shared && !ownerView && !(isManagedBrand && isAgentAcct) && (
          <div id="agent-portal-box" className="bg-white/5 border border-white/10 rounded-2xl p-5 md:p-8">
            <h2 className="text-lg font-bold text-slate-100 mb-5">{isAgentAcct ? 'Your coordinator' : 'Agent portal access'}</h2>
          {/* Agent portal access: invite the agent (or anyone else who
              needs it) onto this deal's read-only portal -- checklist
              status, documents, and the message thread below. Free for
              them, scoped to just this transaction. */}
          <div>
            <p className="text-xs text-slate-500 mb-3">
              {isAgentAcct
                ? 'Invite a transaction coordinator to run this deal with you. They accept from their own Relay TC account, and the deal then appears in both of your transaction lists.'
                : 'Give someone a free login scoped to this deal -- checklist status, documents, and messaging. No password for them to set; they just click the emailed link.'}
            </p>

            {(acceptedAgentUsers.length > 0 || agentInvites.length > 0) && (
              <div className="space-y-1.5 mb-3">
                {acceptedAgentUsers.map((a) => (
                  <div key={a.userId} className="flex items-center gap-2 text-sm">
                    <span className="w-2 h-2 rounded-full bg-green-500 shrink-0" />
                    <span className="text-slate-200">{a.email}</span>
                    <span className="text-slate-500 text-xs">has access</span>
                  </div>
                ))}
                {agentInvites
                  .filter((inv) => inv.status !== 'accepted')
                  .map((inv) => (
                    <div key={inv.id} className="flex items-center gap-2 text-sm">
                      <span className="w-2 h-2 rounded-full bg-slate-500 shrink-0" />
                      <span className="text-slate-300">{inv.email}</span>
                      <span className="text-slate-500 text-xs">invited, not yet accepted</span>
                    </div>
                  ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => (isAgentAcct ? setShowAddCoordinator(true) : setShowInviteAgent(true))}
              className="px-4 py-2 bg-slate-600 hover:bg-slate-500 border border-slate-600 text-slate-100 text-sm font-semibold rounded-lg transition"
            >
              {isAgentAcct ? 'Invite your coordinator' : 'Invite an agent'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddAgentPerson(true)}
              className="ml-2 px-4 py-2 border border-white/10 hover:bg-white/5 text-slate-200 text-sm font-semibold rounded-lg transition"
            >
              ＋ Add an agent
            </button>
            {inviteMessage && <p className="text-xs text-slate-400 mt-2">{inviteMessage}</p>}
          </div>

          </div>
          )}
        {/* External Access: magic links for a lender, title company, or
            inspector -- one document, or just this deal's key dates, no
            login required on their end. See /api/transactions/[id]/
            external-links and the public /external/[token] page. */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-4 md:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-100">External Access</h2>
            <button
              type="button"
              onClick={() => setShowCreateLinkForm((v) => !v)}
              className="text-sm text-blue-400 hover:text-blue-300 font-medium transition"
            >
              {showCreateLinkForm ? 'Cancel' : '+ Share'}
            </button>
          </div>

          {showCreateLinkForm && (
            <div className="bg-slate-800/50 border border-slate-600 rounded-lg p-4 mb-4 space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setNewLinkScope('dates')}
                  className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                    newLinkScope === 'dates' ? 'bg-blue-500 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  Key Dates
                </button>
                <button
                  type="button"
                  onClick={() => setNewLinkScope('document')}
                  className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                    newLinkScope === 'document' ? 'bg-blue-500 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  One Document
                </button>
                <button
                  type="button"
                  onClick={openProgressForm}
                  className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                    newLinkScope === 'progress' ? 'bg-blue-500 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  Client Progress
                </button>
              </div>

              {newLinkScope === 'progress' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-400">
                    A live progress page for your buyer or seller. No login. It updates as you complete steps, and you can revoke it any time.
                  </p>
                  {contacts.some((c) => c.email) && (
                    <select
                      value=""
                      onChange={(e) => {
                        const picked = contacts.find((c) => c.id === e.target.value);
                        if (picked) {
                          setNewClientName(picked.name || '');
                          setNewClientEmail(picked.email || '');
                        }
                      }}
                      aria-label="Choose a client from this deal's contacts"
                      className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="">Choose from this deal&apos;s contacts…</option>
                      {contacts
                        .filter((c) => c.email)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name || c.email}
                            {c.role ? ` · ${c.role}` : ''}
                            {c.name && c.email ? ` · ${c.email}` : ''}
                          </option>
                        ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="Client name (shown on the page), optional"
                    maxLength={100}
                    className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="email"
                    value={newClientEmail}
                    onChange={(e) => setNewClientEmail(e.target.value.replace(/\s/g, ''))}
                    placeholder="Client email (we'll email them the link), optional"
                    className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <textarea
                    value={newClientNote}
                    onChange={(e) => setNewClientNote(e.target.value)}
                    placeholder="A short note for your client, optional"
                    maxLength={1000}
                    rows={3}
                    className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  {renderStepPicker()}
                </div>
              )}

              {newLinkScope === 'document' && (
                <select
                  value={newLinkDocumentId}
                  onChange={(e) => setNewLinkDocumentId(e.target.value)}
                  className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Choose a document...</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.file_name}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="text"
                value={newLinkRecipientLabel}
                onChange={(e) => setNewLinkRecipientLabel(e.target.value)}
                placeholder="Note for yourself (e.g. Wells Fargo -- lender), optional"
                className="w-full bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />

              <button
                type="button"
                onClick={handleCreateExternalLink}
                disabled={isCreatingLink}
                className="w-full px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-lg transition disabled:opacity-50"
              >
                {isCreatingLink ? 'Creating...' : 'Create Link'}
              </button>
            </div>
          )}

          {externalLinksError && <p className="text-xs text-red-400 mb-3">{externalLinksError}</p>}

          {externalLinks.length === 0 ? (
            <p className="text-sm text-slate-500">No external links yet -- share a document or this deal&apos;s dates without giving anyone a login.</p>
          ) : (
            <div className="space-y-2">
              {externalLinks.map((link) => {
                const isExpired = new Date(link.expires_at) < new Date();
                const isRevoked = Boolean(link.revoked_at);
                const isLive = !isExpired && !isRevoked;
                return (
                  <div key={link.id} className="bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm text-slate-100 font-medium truncate">
                          {link.scope === 'document' ? link.document_file_name || 'Document' : link.scope === 'progress' ? `Client Progress${link.client_name ? ` · ${link.client_name}` : ''}` : 'Key Dates'}
                        </p>
                        {link.recipient_label && (
                          <p className="text-xs text-slate-400 truncate">{link.recipient_label}</p>
                        )}
                      </div>
                      <span
                        className={`flex-shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          isLive
                            ? 'bg-green-500/20 border border-green-500/50 text-green-300'
                            : 'bg-slate-600/40 border border-slate-500/50 text-slate-400'
                        }`}
                      >
                        {isRevoked ? 'Revoked' : isExpired ? 'Expired' : 'Active'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Expires {new Date(link.expires_at).toLocaleDateString()}
                      {link.access_count > 0 && ` · opened ${link.access_count} time${link.access_count === 1 ? '' : 's'}`}
                    </p>
                    {isLive && (
                      <div className="flex gap-3 mt-2">
                        <button
                          type="button"
                          onClick={() => handleCopyExternalLink(link)}
                          className="text-xs text-blue-400 hover:text-blue-300 font-medium transition"
                        >
                          {copiedLinkId === link.id ? 'Copied!' : copyFailedLinkId === link.id ? 'Copy failed' : 'Copy link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevokeExternalLink(link.id)}
                          disabled={revokingLinkId === link.id}
                          className="text-xs text-red-400 hover:text-red-300 font-medium transition disabled:opacity-50"
                        >
                          {revokingLinkId === link.id ? 'Revoking...' : 'Revoke'}
                        </button>
                        {link.scope === 'progress' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (editingStepsLinkId === link.id) {
                                setEditingStepsLinkId(null);
                              } else {
                                setClientStepIds(tasks.filter((t) => t.client_visible).map((t) => t.id));
                                setEditingStepsLinkId(link.id);
                              }
                            }}
                            className="text-xs text-slate-300 hover:text-white font-medium transition"
                          >
                            {editingStepsLinkId === link.id ? 'Close' : 'Edit steps shown'}
                          </button>
                        )}
                      </div>
                    )}
                    {isLive && link.scope === 'progress' && editingStepsLinkId === link.id && (
                      <div className="mt-3 space-y-3 border-t border-slate-600 pt-3">
                        {renderStepPicker()}
                        <button
                          type="button"
                          onClick={handleSaveClientSteps}
                          disabled={isSavingSteps}
                          className="px-3 py-1.5 bg-blue-500 hover:bg-blue-400 text-white text-xs font-semibold rounded-lg transition disabled:opacity-50"
                        >
                          {isSavingSteps ? 'Saving...' : 'Save steps'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </fieldset>
        {emailTask && transaction && (
          <StepEmailModal
            key={emailTask.id}
            transactionId={transaction.id}
            taskId={emailTask.id}
            stepName={emailTask.name}
            stepDueDate={emailTask.due_date}
            fileNumber={transaction.file_number}
            propertyAddress={transaction.property_address}
            acceptanceDate={transaction.acceptance_date}
            closingDate={transaction.closing_date}
            agent={agent ? { name: agent.name, email: agent.email } : null}
            contacts={contacts.map((c) => ({ role: c.role, name: c.name, email: c.email }))}
            currentWaitingOn={emailTask.waiting_on ?? null}
            onWaitingSet={(id, waitingOn, since) =>
              setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, waiting_on: waitingOn, waiting_on_since: since } : t)))
            }
            onClose={() => setEmailTask(null)}
          />
        )}
      </div>
    </div>
  );
}
