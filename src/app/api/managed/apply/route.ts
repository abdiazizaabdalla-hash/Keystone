import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { applyAsCoordinator } from '@/lib/managed/service';
import { checkRateLimit } from '@/lib/rateLimit';
import { AuthError } from '@/lib/auth';
import { hasAgentRole } from '@/lib/privileged';
import { notifyOperator } from '@/lib/operatorNotify';

// A coordinator applies to receive managed files. Uses their existing Relay login, so their own deals and managed files share one account.
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    if (hasAgentRole(user)) throw new AuthError('Coordinator accounts apply here. Agents hand files off instead.', 403);
    if (!(await checkRateLimit(`managed-apply:${user.id}`, 5, 86400))) throw new AuthError('Too many attempts today.', 429);
    const b = await request.json().catch(() => ({}));
    await applyAsCoordinator(user, { states: String(b.states || '').split(/[\s,]+/), dealTypes: Array.isArray(b.dealTypes) ? b.dealTypes : [], capacity: Number(b.capacity), years: Number(b.years) || 0, website: String(b.website || ''), business: String(b.business || ''), bio: String(b.bio || '') });
    await notifyOperator({ subject: `RelayManaged coordinator application: ${user.email ?? 'new applicant'}`, title: 'New coordinator application', replyTo: user.email ?? undefined, rows: [['Email', user.email], ['States', String(b.states || '')], ['Years', String(b.years || '')], ['Capacity per month', String(b.capacity || '')], ['Website', String(b.website || '')], ['Business', String(b.business || '')], ['Bio', String(b.bio || '')]] });
    return NextResponse.json({ status: 'applied' });
  } catch (e) { return fail(e, 'apply'); }
}
