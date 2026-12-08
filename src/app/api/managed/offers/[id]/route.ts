import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { acceptOffer, collectDeposit, declineOffer } from '@/lib/managed/service';
import { stripeRails } from '@/lib/managed/rails';
import { hasCurrentSignature } from '@/lib/managed/agreementStore';

const MESSAGE: Record<string, string> = { gone: 'Another coordinator accepted this file first.', expired: 'This offer has expired.', not_yours: 'Offer not found.', unavailable: 'Turn your availability on to accept files.', capacity: 'You are at your monthly capacity.', error: 'Could not accept this file. Please try again.' };

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const { id } = await params;
    const { action } = await request.json().catch(() => ({}));
    if (action === 'decline') { await declineOffer(id, user); return NextResponse.json({ status: 'declined' }); }
    if (action !== 'accept') return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    if (!(await hasCurrentSignature(user.id))) return NextResponse.json({ error: 'Sign the coordinator agreement before accepting a file.', code: 'agreement' }, { status: 403 });
    const r = await acceptOffer(id, user);
    if (r.result === 'ok' && r.requestId) await collectDeposit(r.requestId, stripeRails).catch((e) => console.error('managed deposit failed:', e));
    if (r.result !== 'ok') return NextResponse.json({ error: MESSAGE[r.result] }, { status: r.result === 'not_yours' ? 404 : r.result === 'error' ? 500 : 409 });
    return NextResponse.json({ status: 'accepted', requestId: r.requestId });
  } catch (e) { return fail(e, 'offer'); }
}
