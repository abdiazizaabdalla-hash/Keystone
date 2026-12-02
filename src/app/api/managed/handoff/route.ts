import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail, requireWorkspaceOwner } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { createRequest } from '@/lib/managed/service';
import { checkRateLimit } from '@/lib/rateLimit';
import { AuthError } from '@/lib/auth';

// An agent hands one of their own files (already created in their workspace) to RelayManaged.
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    requireWorkspaceOwner(user);
    if (!(await checkRateLimit(`managed-handoff:${user.id}`, 30, 3600))) throw new AuthError('Too many hand-offs this hour. Please wait.', 429);
    const b = await request.json().catch(() => ({}));
    const row = await createRequest(user, { kind: b.kind, fileId: String(b.fileId || ''), city: String(b.city || ''), state: String(b.state || ''), dealType: String(b.dealType || ''), side: typeof b.side === 'string' ? b.side : undefined, keyDate: String(b.keyDate || '') });
    return NextResponse.json({ id: row.id, number: row.number, status: row.status });
  } catch (e) { return fail(e, 'hand-off'); }
}
