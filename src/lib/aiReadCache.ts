import { supabaseServer } from './supabase';
import { fileHashOf, isFresh } from './aiReadCacheCore';
export { cacheVersion } from './aiReadCacheCore';

// Same person + exact same file + same model and prompt version = reuse the earlier AI contract read instead of paying again.
// Never throws: if the table is missing or the database is down, the read simply runs as before. See add-ai-read-cache.sql.
export async function getCachedRead(userId: string, base64: string, version: string): Promise<Record<string, unknown> | null> {
  try {
    const { data } = await supabaseServer.from('ai_read_cache').select('result, created_at').eq('user_id', userId).eq('file_hash', fileHashOf(base64)).eq('version', version).maybeSingle();
    if (!data || !isFresh(data.created_at as string)) return null;
    const r = data.result;
    return r && typeof r === 'object' && !Array.isArray(r) ? (r as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function putCachedRead(userId: string, base64: string, version: string, result: Record<string, unknown>): Promise<void> {
  try {
    await supabaseServer.from('ai_read_cache').upsert({ user_id: userId, file_hash: fileHashOf(base64), version, result, created_at: new Date().toISOString() }, { onConflict: 'user_id,file_hash,version' });
  } catch {
    /* a cache that cannot save is just a cache miss next time */
  }
}
