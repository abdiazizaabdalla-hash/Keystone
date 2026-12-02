'use client';
import { authFetch } from '@/lib/authClient';

export const money = (cents: number | null | undefined) => (cents == null ? '—' : (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }));
export const STATUS_LABEL: Record<string, string> = { submitted: 'Finding a coordinator', offered: 'Offered to coordinators', assigned: 'Coordinator matched', in_progress: 'In progress', awaiting_confirmation: 'Awaiting closing confirmation', closed: 'Closed and paid', unfilled: 'Needs attention', cancelled: 'Cancelled' };
export const inputCls = 'w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400';
export const btnCls = 'px-4 py-2 bg-blue-500 hover:bg-blue-400 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition';
export const btnLine = 'px-3 py-1.5 border border-white/15 hover:border-white/30 text-slate-200 text-xs font-semibold rounded-lg transition';
export const cardCls = 'bg-white/5 border border-white/10 rounded-2xl p-5';

export function timeLeft(iso: string, now = Date.now()) {
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return 'expired';
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return h >= 1 ? `${h}h ${m}m left` : `${m}m left`;
}

/** POST helper that returns the server's message on failure, so every button can show a real reason. */
export async function post(url: string, body: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await authFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data: res.ok ? data : { error: data.error || 'Something went wrong.' } };
}
