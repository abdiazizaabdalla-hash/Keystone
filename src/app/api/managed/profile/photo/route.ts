import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { checkRateLimit } from '@/lib/rateLimit';
import { AuthError } from '@/lib/auth';
import { AVATAR_BUCKET, checkAvatar } from '@/lib/managed/avatar';

// The caller's own profile photo. Stored under their own user id in a public bucket; the address is kept on their account (and on their coordinator profile).
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    if (!(await checkRateLimit(`managed-photo:${user.id}`, 20, 3600))) throw new AuthError('Too many uploads. Try again later.', 429);
    const form = await request.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'Choose an image first.' }, { status: 422 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = checkAvatar(bytes);
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 422 });

    const path = `${user.id}/${Date.now()}.${check.ext}`;
    let up = await db.storage.from(AVATAR_BUCKET).upload(path, bytes, { contentType: check.contentType, upsert: true });
    if (up.error && /not found|does not exist/i.test(up.error.message)) {
      await db.storage.createBucket(AVATAR_BUCKET, { public: true, fileSizeLimit: 2 * 1024 * 1024, allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'] });
      up = await db.storage.from(AVATAR_BUCKET).upload(path, bytes, { contentType: check.contentType, upsert: true });
    }
    if (up.error) throw up.error;
    const url = db.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;

    const { data: au } = await db.auth.admin.getUserById(user.id);
    const { error } = await db.auth.admin.updateUserById(user.id, { user_metadata: { ...(au.user?.user_metadata || {}), avatar_url: url } });
    if (error) throw error;
    await db.from('managed_coordinators').update({ photo_url: url }).eq('user_id', user.id);
    return NextResponse.json({ ok: true, url });
  } catch (e) { return fail(e, 'profile photo'); }
}
