'use client';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { useAutomationAccess } from '@/lib/useAutomationAccess';

// Settings > Integrations: API keys (read-only) and webhooks that send deal events to Zapier, Make, Slack automations or your own code.
// Secrets and keys are shown once, right after they are created; Relay keeps only a hash of the key.
interface Key { id: string; name: string; key_prefix: string; last_used_at: string | null; created_at: string }
interface Delivery { status: string; event_type: string; last_status_code: number | null; last_error: string | null }
interface Endpoint { id: string; url: string; enabled: boolean; disabled_reason: string | null; events: string[]; recent: Delivery[] }

const btn = 'px-4 py-2 border border-slate-500 hover:border-blue-400 text-slate-100 font-semibold rounded-lg transition text-sm disabled:opacity-50';
const input = 'w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100';

export default function IntegrationsCard() {
  const { allowed, ready } = useAutomationAccess();
  const [keys, setKeys] = useState<Key[]>([]);
  const [hooks, setHooks] = useState<Endpoint[]>([]);
  const [keyName, setKeyName] = useState('');
  const [hookUrl, setHookUrl] = useState('');
  const [shown, setShown] = useState<{ label: string; value: string } | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [gated, setGated] = useState(false);

  const load = useCallback(async () => {
    const [k, w] = await Promise.all([authFetch('/api/integrations/api-keys'), authFetch('/api/integrations/webhooks')]);
    if (k.status === 403) {
      setGated(true); // not open to this account (plan or closed beta): show nothing
      return;
    }
    if (k.status === 403) {
      setGated(true); // not open to this account (plan or closed beta): show nothing
      return;
    }
    if (k.ok) setKeys((await k.json()).keys ?? []);
    if (w.ok) setHooks((await w.json()).endpoints ?? []);
  }, []);

  useEffect(() => {
    if (!ready || !allowed) return;
    // Deferred a tick so the state updates inside load() are not a synchronous call in the effect body.
    void Promise.resolve().then(load).catch(() => {});
  }, [ready, allowed, load]);

  if (!ready || !allowed || gated) return null;

  async function call(path: string, init: RequestInit, onOk?: (data: Record<string, unknown>) => void) {
    setBusy(true);
    setMessage('');
    try {
      const res = await authFetch(path, { ...init, headers: { 'Content-Type': 'application/json' } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'That did not work');
      onOk?.(data);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'That did not work');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mb-6">
      <summary className="cursor-pointer text-sm font-semibold text-slate-300 hover:text-slate-100 mb-3">Advanced: Zapier and developers</summary>
    <div className="bg-slate-900 border border-slate-700 rounded-xl p-6">
      <h2 className="text-lg font-bold text-slate-100 mb-1">Webhooks and API keys</h2>
      <p className="text-sm text-slate-400 mb-5">
        Send deal events (a date changes, a document arrives, a deal closes) to another tool, or read your deals from your own code. Zapier needs a paid plan on their side to receive webhooks.
      </p>
      {shown && (
        <div className="bg-amber-500/10 border border-amber-500/40 rounded-lg p-3 mb-5">
          <p className="text-sm text-amber-200 mb-2">{shown.label} Copy it now. It will not be shown again.</p>
          <code className="block break-all text-xs text-slate-100 bg-slate-800 rounded p-2 select-all">{shown.value}</code>
          <button type="button" className={`${btn} mt-2`} onClick={() => setShown(null)}>I have copied it</button>
        </div>
      )}
      {message && <p className="text-sm text-red-300 mb-4">{message}</p>}

      <h3 className="text-sm font-semibold text-slate-100 mb-2">Webhooks</h3>
      {hooks.map((h) => (
        <div key={h.id} className="bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-3 mb-2">
          <p className="text-sm text-slate-100 break-all">{h.url}</p>
          <p className="text-xs text-slate-400 mb-2">
            {h.enabled ? 'On' : `Off${h.disabled_reason ? `: ${h.disabled_reason}` : ''}`}. {h.events.length ? h.events.join(', ') : 'All events'}.
            {h.recent[0] ? ` Last: ${h.recent[0].event_type} ${h.recent[0].status}${h.recent[0].last_error ? ` (${h.recent[0].last_error})` : ''}.` : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} disabled={busy} onClick={() => void call(`/api/integrations/webhooks/${h.id}`, { method: 'POST' }, (d) => setMessage(d.outcome === 'delivered' ? 'Test delivered.' : `Test failed: ${d.error ?? 'no answer'}`))}>Send test</button>
            <button type="button" className={btn} disabled={busy} onClick={() => void call(`/api/integrations/webhooks/${h.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !h.enabled }) })}>{h.enabled ? 'Turn off' : 'Turn on'}</button>
            <button type="button" className={btn} disabled={busy} onClick={() => void call(`/api/integrations/webhooks/${h.id}`, { method: 'DELETE' })}>Delete</button>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2 mb-6">
        <input className={`${input} flex-1 min-w-[14rem]`} placeholder="https://hooks.zapier.com/..." value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} aria-label="Webhook URL" />
        <button type="button" className={btn} disabled={busy || !hookUrl.trim()} onClick={() => void call('/api/integrations/webhooks', { method: 'POST', body: JSON.stringify({ url: hookUrl }) }, (d) => { setHookUrl(''); setShown({ label: 'Signing secret for this webhook.', value: String(d.secret) }); })}>Add webhook</button>
      </div>

      <h3 className="text-sm font-semibold text-slate-100 mb-2">API keys</h3>
      <p className="text-xs text-slate-400 mb-2">Read-only. Send as <code>Authorization: Bearer your_key</code> to <code>/api/v1/deals</code>.</p>
      {keys.map((k) => (
        <div key={k.id} className="flex items-center justify-between gap-3 bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-2 mb-2">
          <div>
            <p className="text-sm text-slate-100">{k.name} <span className="text-slate-400">{k.key_prefix}…</span></p>
            <p className="text-xs text-slate-400">{k.last_used_at ? `Last used ${new Date(k.last_used_at).toLocaleDateString()}` : 'Never used'}</p>
          </div>
          <button type="button" className={btn} disabled={busy} onClick={() => void call(`/api/integrations/api-keys/${k.id}`, { method: 'DELETE' })}>Revoke</button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <input className={`${input} flex-1 min-w-[14rem]`} placeholder="Key name, for example Zapier" value={keyName} onChange={(e) => setKeyName(e.target.value)} aria-label="Key name" />
        <button type="button" className={btn} disabled={busy || !keyName.trim()} onClick={() => void call('/api/integrations/api-keys', { method: 'POST', body: JSON.stringify({ name: keyName }) }, (d) => { setKeyName(''); setShown({ label: 'Your new API key.', value: String(d.key) }); })}>Create key</button>
      </div>
    </div>
    </details>
  );
}
