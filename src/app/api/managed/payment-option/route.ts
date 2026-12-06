import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { pricingFor } from '@/lib/managed/service';
import { isPaymentOption, splitFee, upfrontPercent, type PaymentOption } from '@/lib/managed/upfront';

// How the caller pays for files they hand off: a deposit now and the rest at closing, or everything now. Saved on their own account.
async function summary(userId: string, option: PaymentOption) {
  const p = await pricingFor(userId);
  return { option, feeCents: p.feeCents, percent: upfrontPercent(), ...splitFee(p.feeCents, option, upfrontPercent()) };
}
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const { data: au } = await db.auth.admin.getUserById(user.id);
    const saved = au.user?.user_metadata?.managed_payment_option;
    const option: PaymentOption = isPaymentOption(saved) ? saved : 'split';
    return NextResponse.json({ ...(await summary(user.id, option)), other: await summary(user.id, option === 'split' ? 'full' : 'split') });
  } catch (e) { return fail(e, 'payment option'); }
}
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const b = await request.json().catch(() => ({}));
    if (!isPaymentOption(b.option)) return NextResponse.json({ error: 'Choose split or full.' }, { status: 422 });
    const { data: au } = await db.auth.admin.getUserById(user.id);
    const { error } = await db.auth.admin.updateUserById(user.id, { user_metadata: { ...(au.user?.user_metadata || {}), managed_payment_option: b.option } });
    if (error) throw error;
    return NextResponse.json({ ok: true, ...(await summary(user.id, b.option)) });
  } catch (e) { return fail(e, 'payment option save'); }
}
