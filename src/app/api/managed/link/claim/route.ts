import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, assertHandOffOn, fail, requireWorkspaceOwner } from '@/lib/managed/http';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { audit, createRequest, getCoordinator } from '@/lib/managed/service';
import { checkRateLimit } from '@/lib/rateLimit';
import { notifyOperator } from '@/lib/operatorNotify';
import { linkSecret, sameEmail, verifyLink } from '@/lib/managed/handoffLink';

// RelayManaged: a signed-in agent finishes a hand-off that started on relaytc.com. It goes out exactly like a normal hand-off, with the details filled in.
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    assertHandOffOn();
    const { user } = await getUserFromRequest(request);
    requireWorkspaceOwner(user);
    if (await getCoordinator(user.id)) throw new AuthError('Coordinators receive files. Handing a file off is for agents and brokerages.', 403);
    if (!(await checkRateLimit(`managed-link-claim:${user.id}`, 20, 3600))) throw new AuthError('Too many hand-offs this hour. Please wait.', 429);
    const b = await request.json().catch(() => ({}));
    const p = verifyLink(String(b.token || ''), linkSecret());
    if (!p) throw new AuthError('This hand-off link is not valid or has expired. Open the file in RelayTC and try again.', 400);
    if (!sameEmail(p.email, user.email)) throw new AuthError(`This file was handed off by ${p.email}. Sign in to RelayManaged with that email to continue.`, 403);
    // Clicking twice, or opening the link again, returns the hand-off that already exists.
    const ref = `relay:${p.kind}:${p.fileId}`;
    const { data: prior } = await db.from('managed_audit').select('target').eq('action', 'request.linked').eq('detail', ref).order('at', { ascending: false }).limit(1).maybeSingle();
    if (prior?.target) {
      const { data: existing } = await db.from('managed_requests').select('id, number, status').eq('number', prior.target).maybeSingle();
      if (existing && !['cancelled', 'closed'].includes(existing.status as string)) return NextResponse.json({ id: existing.id, number: existing.number, status: existing.status, already: true });
    }
    const row = await createRequest(user, { kind: p.kind, city: String(b.city || ''), state: String(b.state || ''), dealType: String(b.dealType || ''), side: typeof b.side === 'string' ? b.side : undefined, keyDate: String(b.keyDate || '') });
    await audit(user.email || user.id, 'request.linked', row.number, ref);
    await notifyOperator({ subject: `RelayManaged new hand-off ${row.number} (from RelayTC)`, title: `New hand-off ${row.number} from RelayTC`, rows: [['From', user.email], ['Address', p.address], ['Type', p.kind], ['Deal', String(b.dealType || '')], ['Location', `${String(b.city || '')}, ${String(b.state || '')}`], ['Key date', String(b.keyDate || '')]] });
    return NextResponse.json({ id: row.id, number: row.number, status: row.status });
  } catch (e) { return fail(e, 'link claim'); }
}
