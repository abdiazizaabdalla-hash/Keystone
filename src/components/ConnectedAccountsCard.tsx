'use client';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { useAutomationAccess } from '@/lib/useAutomationAccess';

// Settings > Connected accounts. Slack today: click Connect, sign in to Slack, pick a channel, switch on what to post. No other account needed.
interface Status {
  available: boolean;
  connected: boolean;
  needsReconnect: boolean;
  workspace: string | null;
  config: { channelId: string | null; channelName: string | null; events: string[] };
  eventChoices: { id: string; label: string }[];
}

const btn = 'px-4 py-2 border border-slate-500 hover:border-blue-400 text-slate-100 font-semibold rounded-lg transition text-sm disabled:opacity-50';
const primary = 'px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg transition text-sm disabled:opacity-50';

export default function ConnectedAccountsCard() {
  const { allowed, ready } = useAutomationAccess();
  const [st, setSt] = useState<Status | null>(null);
  const [channels, setChannels] = useState<{ id: string; name: string }[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await authFetch('/api/integrations/slack/status');
    if (!res.ok) return;
    const s = (await res.json()) as Status;
    setSt(s);
    if (s.connected && !s.needsReconnect) {
      const c = await authFetch('/api/integrations/slack/channels');
      if (c.ok) setChannels((await c.json()).channels ?? []);
    }
  }, []);

  useEffect(() => {
    if (!ready || !allowed) return;
    // Deferred a tick so the state updates inside load() are not a synchronous call in the effect body.
    void Promise.resolve().then(async () => {
      const result = new URLSearchParams(window.location.search).get('slack');
      if (result === 'connected') setMessage('Slack is connected. Pick a channel below.');
      const why = new URLSearchParams(window.location.search).get('why');
      const reasons: Record<string, string> = {
        denied: 'You chose not to allow Slack.',
        state: 'The sign-in took too long or was started from another page. Click Connect Slack again.',
        redirect: 'Slack does not recognise this address as a sign-in return address.',
        client: 'The Slack keys on this server are wrong.',
        code: 'That Slack sign-in was already used. Click Connect Slack again.',
        exchange: 'Slack did not accept the sign-in.',
        save: 'Slack accepted the sign-in but Relay could not save the connection.',
      };
      if (result === 'error') setMessage(`Slack did not connect. ${(why && reasons[why]) || 'Try again.'}`);
      await load();
    }).catch(() => {});
  }, [ready, allowed, load]);

  if (!ready || !allowed || !st) return null;

  async function post(path: string, body?: unknown) {
    setBusy(true);
    setMessage('');
    try {
      const res = await authFetch(path, { method: path.endsWith('/config') ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'That did not work');
      return data as Record<string, unknown>;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'That did not work');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function connect() {
    const d = await post('/api/integrations/slack/start');
    if (d && typeof d.url === 'string') window.location.href = d.url;
  }

  async function save(next: Partial<Status['config']>) {
    const merged = { ...st!.config, ...next };
    const d = await post('/api/integrations/slack/config', merged);
    if (d) setSt({ ...st!, config: merged });
  }

  const cfg = st.config;
  return (
    <div id="integrations" className="bg-slate-900 border border-slate-700 rounded-xl p-6 mb-6">
      <h2 className="text-lg font-bold text-slate-100 mb-1">Connected accounts</h2>
      <p className="text-sm text-slate-400 mb-5">Click Connect, sign in, and Relay does the rest. Nothing to copy or paste.</p>
      {message && <p className="text-sm text-slate-300 mb-4">{message}</p>}
      <div className="bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-100">Slack</p>
            <p className="text-xs text-slate-400">
              {!st.available ? 'Not available yet.' : !st.connected ? 'Post deal updates to a channel your team already reads.' : st.needsReconnect ? 'Slack needs to be connected again.' : `Connected to ${st.workspace ?? 'Slack'}.`}
            </p>
          </div>
          {st.available && (!st.connected || st.needsReconnect) && <button type="button" className={primary} disabled={busy} onClick={() => void connect()}>Connect Slack</button>}
        </div>

        {st.connected && !st.needsReconnect && (
          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1" htmlFor="slack-channel">Channel</label>
              <select
                id="slack-channel"
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100"
                value={cfg.channelId ?? ''}
                disabled={busy}
                onChange={(e) => {
                  const c = channels.find((x) => x.id === e.target.value);
                  void save({ channelId: c?.id ?? null, channelName: c?.name ?? null });
                }}
              >
                <option value="">Choose a channel…</option>
                {channels.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
              </select>
              <p className="text-xs text-slate-500 mt-1">Public channels only. Relay can post without being invited.</p>
            </div>
            <fieldset>
              <legend className="text-xs text-slate-400 mb-1">Post to Slack when…</legend>
              {st.eventChoices.map((ev) => (
                <label key={ev.id} className="flex items-center gap-2 text-sm text-slate-200 py-0.5">
                  <input type="checkbox" disabled={busy} checked={cfg.events.includes(ev.id)} onChange={(e) => void save({ events: e.target.checked ? [...cfg.events, ev.id] : cfg.events.filter((x) => x !== ev.id) })} />
                  {ev.label}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn} disabled={busy || !cfg.channelId} onClick={async () => { const d = await post('/api/integrations/slack/test'); if (d) setMessage(d.ok ? 'Test message sent.' : `Test failed: ${String(d.error ?? 'unknown')}`); }}>Send a test message</button>
              <button type="button" className={btn} disabled={busy} onClick={async () => { if (await post('/api/integrations/slack/disconnect')) { setChannels([]); await load(); setMessage('Slack disconnected.'); } }}>Disconnect</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
