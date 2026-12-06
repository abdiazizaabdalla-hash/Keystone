import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { loadManagedRole } from '@/lib/managed/role';

// What this person is on RelayManaged (coordinator, client, admin, or a Relay account that has not applied). Reads only their own account.
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    return NextResponse.json({ ...(await loadManagedRole(user)), email: user.email ?? null, name: (user.user_metadata?.full_name as string | undefined) ?? null });
  } catch (e) { return fail(e, 'me'); }
}
