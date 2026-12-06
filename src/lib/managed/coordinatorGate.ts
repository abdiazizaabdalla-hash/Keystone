import { isManagedBrand } from '@/lib/brand';
import { supabaseServer } from '@/lib/supabase';

/** On RelayManaged, an approved coordinator works the files they accept without a Relay subscription: the managed service covers it.
 *  (On relaytc.com this is always false, so a Relay trial or plan still decides what they can do there.) */
export async function isApprovedManagedCoordinator(userId: string): Promise<boolean> {
  if (!isManagedBrand) return false;
  try {
    const { data } = await supabaseServer.from('managed_coordinators').select('status').eq('user_id', userId).in('status', ['active', 'paused']).maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}
