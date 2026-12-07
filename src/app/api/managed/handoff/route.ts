import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, assertHandOffOn, fail, requireWorkspaceOwner } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { createRequest, getCoordinator } from '@/lib/managed/service';
import { checkRateLimit } from '@/lib/rateLimit';
import { AuthError } from '@/lib/auth';
import { notifyOperator } from '@/lib/operatorNotify';

// An agent asks RelayManaged for a coordinator, with or without a file yet. With no file, it is created once a coordinator accepts.
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    assertHandOffOn();
    const { user } = await getUserFromRequest(request);
    requireWorkspaceOwner(user);
    if (await getCoordinator(user.id)) throw new AuthError('Coordinators receive files. Handing a file off is for agents and brokerages.', 403);
    if (!(await checkRateLimit(`managed-handoff:${user.id}`, 30, 3600))) throw new AuthError('Too many hand-offs this hour. Please wait.', 429);
    const b = await request.json().catch(() => ({}));
    const row = await createRequest(user, { kind: b.kind, fileId: b.fileId ? String(b.fileId) : undefined, city: String(b.city || ''), state: String(b.state || ''), dealType: String(b.dealType || ''), side: typeof b.side === 'string' ? b.side : undefined, keyDate: String(b.keyDate || '') });
    await notifyOperator({ subject: `RelayManaged new hand-off ${row.number}`, title: `New hand-off ${row.number}`, rows: [['From', user.email], ['Type', String(b.kind || '')], ['Deal', String(b.dealType || '')], ['Location', `${String(b.city || '')}, ${String(b.state || '')}`], ['Key date', String(b.keyDate || '')]] });
    return NextResponse.json({ id: row.id, number: row.number, status: row.status });
  } catch (e) { return fail(e, 'hand-off'); }
}
