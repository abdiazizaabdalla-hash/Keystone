import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { getCoordinator, monthLoads, offersFor } from '@/lib/managed/service';

// A coordinator's open offers and standing. Redacted: no address, client or brokerage until they accept.
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const c = await getCoordinator(user.id);
    if (!c) return NextResponse.json({ coordinator: null, offers: [] });
    const [offers, loads] = await Promise.all([c.status === 'active' ? offersFor(user.id) : [], monthLoads(new Date())]);
    return NextResponse.json({ coordinator: { status: c.status, available: c.available, capacity: c.monthly_capacity, load: loads[user.id] ?? 0, states: c.states, dealTypes: c.deal_types }, offers });
  } catch (e) { return fail(e, 'offers'); }
}
