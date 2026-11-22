import { createHash } from 'node:crypto';

// Pure keys and freshness rules for the AI read cache (no database), so they are unit-testable.
export const CACHE_MAX_AGE_DAYS = 30;

export function fileHashOf(base64: string): string {
  return createHash('sha256').update(base64).digest('hex');
}

/** Changing the model or this prompt version makes old entries unreachable. */
export function cacheVersion(model: string, promptVersion: string): string {
  return `${model}|${promptVersion}`;
}

export function isFresh(createdAt: string, now = Date.now()): boolean {
  const t = Date.parse(createdAt);
  return Number.isFinite(t) && now - t < CACHE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
}

