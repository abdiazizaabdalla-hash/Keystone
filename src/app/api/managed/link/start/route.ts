import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { checkRateLimit } from '@/lib/rateLimit';
import { isManagedBrand } from '@/lib/brand';
import { linkSecret, managedSiteUrl, signLink } from '@/lib/managed/handoffLink';
import { fail } from '@/lib/managed/http';

// relaytc.com only: an agent picks one of their own files and gets a signed link to hand it off on RelayManaged.
export async function POST(request: NextRequest) {
  try {
    if (isManagedBrand || !linkSecret()) throw new AuthError('Not available', 404);
    const { user } = await getUserFromRequest(request);
    if (!user.email) throw new AuthError('Your account needs an email address first.', 400);
    if (!(await checkRateLimit(`managed-link:${user.id}`, 30, 3600))) throw new AuthError('Too many requests. Please wait a bit.', 429);
    const b = await request.json().catch(() => ({}));
    const kind = b.kind === 'listing' ? 'listing' : b.kind === 'transaction' ? 'transaction' : null;
    const fileId = typeof b.fileId === 'string' ? b.fileId : '';
    if (!kind || !fileId) throw new AuthError('Choose a file to hand off.', 400);
    // Only the owner of the file can hand it off from here.
    const table = kind === 'listing' ? 'listings' : 'transactions';
    const dateCol = kind === 'listing' ? 'planned_list_date' : 'closing_date';
    const { data: file } = await db.from(table).select(`id, tc_user_id, property_address, ${dateCol}`).eq('id', fileId).maybeSingle();
    const row = file as unknown as Record<string, string | null> | null;
    if (!row || row.tc_user_id !== user.id) throw new AuthError('File not found', 404);
    const token = signLink({
      email: user.email,
      name: String(user.user_metadata?.full_name || user.user_metadata?.name || ''),
      kind, fileId,
      address: String(row.property_address || ''),
      keyDate: String(row[dateCol] || '').slice(0, 10),
    }, linkSecret());
    return NextResponse.json({ url: `${managedSiteUrl()}/link?t=${encodeURIComponent(token)}` });
  } catch (e) { return fail(e, 'link start'); }
}
