import { NextRequest, NextResponse } from 'next/server';
import { isFeatureOn } from '@/lib/features';
import { retryWaitingPayouts, sweepAutoConfirm, sweepOffers } from '@/lib/managed/service';
import { stripeRails } from '@/lib/managed/rails';

// Daily: expire stale offers and move files on, auto-confirm closings the client has not answered after 5 business days,
// and release payouts that were waiting for a coordinator to finish Stripe setup.
// Call with `Authorization: Bearer ${CRON_SECRET}` (Vercel Cron sends it when CRON_SECRET is set).
export async function GET(request: NextRequest) {
  if (!isFeatureOn('managed')) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  await sweepOffers();
  const settled = await sweepAutoConfirm(stripeRails);
  const released = await retryWaitingPayouts(stripeRails);
  return NextResponse.json({ ok: true, settled, released });
}
