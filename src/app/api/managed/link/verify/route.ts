import { NextRequest, NextResponse } from 'next/server';
import { isManagedBrand } from '@/lib/brand';
import { linkSecret, verifyLink } from '@/lib/managed/handoffLink';
import { checkRateLimit } from '@/lib/rateLimit';

// RelayManaged: the /link page asks whether a hand-off link is genuine, and what it says, before the agent signs in.
export async function POST(request: NextRequest) {
  if (!isManagedBrand) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  if (!(await checkRateLimit(`managed-link-verify:${ip}`, 60, 3600))) return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
  const b = await request.json().catch(() => ({}));
  const p = verifyLink(String(b.token || ''), linkSecret());
  if (!p) return NextResponse.json({ error: 'This hand-off link is not valid or has expired. Open the file in RelayTC and try again.' }, { status: 400 });
  return NextResponse.json({ email: p.email, name: p.name, kind: p.kind, address: p.address, keyDate: p.keyDate });
}
