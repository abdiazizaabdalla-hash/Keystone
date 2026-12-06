import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { cleanProfile } from '@/lib/managed/profileRules';

// The caller's own profile: name, business name and phone for everyone; bio, experience, website and photo for coordinators. Keyed on the caller id.
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const { data: au } = await db.auth.admin.getUserById(user.id);
    const m = (au.user?.user_metadata || {}) as Record<string, unknown>;
    const { data: c } = await db.from('managed_coordinators').select('*').eq('user_id', user.id).maybeSingle();
    return NextResponse.json({
      avatarUrl: String(m.avatar_url || c?.photo_url || ''), email: au.user?.email ?? '', fullName: String(m.full_name || ''), businessName: String(m.business_name || c?.business_name || ''), phone: String(m.phone || ''),
      coordinator: c ? { bio: c.bio ?? '', years: c.years_experience ?? 0, website: c.website ?? '', photoUrl: c.photo_url ?? '', status: c.status } : null,
    });
  } catch (e) { return fail(e, 'profile'); }
}
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const body = await request.json().catch(() => ({}));
    const p = cleanProfile(body);
    if (!p.ok) return NextResponse.json({ error: p.error }, { status: 422 });
    const { data: au } = await db.auth.admin.getUserById(user.id);
    const meta = { ...(au.user?.user_metadata || {}), full_name: p.value.fullName, business_name: p.value.businessName, phone: p.value.phone };
    const { error } = await db.auth.admin.updateUserById(user.id, { user_metadata: meta });
    if (error) throw error;
    const { data: c } = await db.from('managed_coordinators').select('user_id').eq('user_id', user.id).maybeSingle();
    if (c) {
      const upd: Record<string, unknown> = { business_name: p.value.businessName || null, bio: p.value.bio, website: p.value.website || null, years_experience: p.value.years };
      const { error: e2 } = await db.from('managed_coordinators').update(upd).eq('user_id', user.id);
      if (e2) throw e2;
      if (p.value.photoUrl !== undefined) await db.from('managed_coordinators').update({ photo_url: p.value.photoUrl || null }).eq('user_id', user.id); // needs add-managed-profile.sql; ignored until then
    }
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e, 'profile save'); }
}
