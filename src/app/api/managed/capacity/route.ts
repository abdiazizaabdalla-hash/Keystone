import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { cleanCapacity } from '@/lib/managed/avatar';
import { monthLoads } from '@/lib/managed/service';
import { hasCurrentSignature } from '@/lib/managed/agreementStore';

// An approved coordinator sets how many files a month they take and whether they are taking new ones. Keyed on the caller id.
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const { data: c } = await db.from('managed_coordinators').select('status, available, monthly_capacity').eq('user_id', user.id).maybeSingle();
    if (!c) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const loads = await monthLoads(new Date());
    return NextResponse.json({ status: c.status, available: c.available, capacity: c.monthly_capacity, used: loads[user.id] ?? 0, signed: await hasCurrentSignature(user.id) });
  } catch (e) { return fail(e, 'capacity'); }
}
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const b = await request.json().catch(() => ({}));
    const { data: c } = await db.from('managed_coordinators').select('status').eq('user_id', user.id).maybeSingle();
    if (!c) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (c.status !== 'active' && c.status !== 'paused') return NextResponse.json({ error: 'You can change this once you are approved.' }, { status: 403 });
    const upd: Record<string, unknown> = {};
    if (b.capacity !== undefined) {
      const n = cleanCapacity(b.capacity);
      if (n === null) return NextResponse.json({ error: 'Choose a whole number from 1 to 30.' }, { status: 422 });
      upd.monthly_capacity = n;
    }
    if (typeof b.available === 'boolean') {
      if (b.available && !(await hasCurrentSignature(user.id))) return NextResponse.json({ error: 'Sign the coordinator agreement first.', code: 'agreement' }, { status: 403 });
      upd.available = b.available;
    }
    if (!Object.keys(upd).length) return NextResponse.json({ error: 'Nothing to change.' }, { status: 422 });
    const { error } = await db.from('managed_coordinators').update(upd).eq('user_id', user.id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e, 'capacity save'); }
}
