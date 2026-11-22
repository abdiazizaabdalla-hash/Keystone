'use client';

import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';

// "Get the app": install Relay to the home screen and turn on push notifications for this device.

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export default function AppInstallCard() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [canPush, setCanPush] = useState(false);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const vapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    Promise.resolve().then(async () => {
      setInstalled(window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
      setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
      setCanPush(supported && !!vapid);
      if (supported) {
        try {
          const reg = await navigator.serviceWorker.ready;
          setOn(!!(await reg.pushManager.getSubscription()) && Notification.permission === 'granted');
        } catch {
          /* ignore */
        }
      }
    });
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [vapid]);

  const turnOn = async () => {
    setBusy(true);
    setNote('');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setNote('Notifications are blocked for this site. Allow them in your browser settings, then try again.');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapid as string) }));
      const res = await authFetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON() }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Could not turn on notifications.');
      setOn(true);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not turn on notifications.');
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    setNote('');
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await authFetch('/api/push/subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setOn(false);
    } catch {
      setNote('Could not turn off notifications.');
    } finally {
      setBusy(false);
    }
  };

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    setInstallEvent(null);
  };

  return (
    <div id="app" className="bg-slate-900/60 border border-white/10 rounded-2xl p-6 scroll-mt-6">
      <h2 className="text-lg font-bold text-slate-100 mb-1">Get the app</h2>
      <p className="text-sm text-slate-400 mb-5">Put Relay on your home screen and get a notification on this device when something happens on your files.</p>

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-100">Install Relay</p>
            <p className="text-xs text-slate-500">
              {installed ? 'Relay is installed on this device.' : isIos ? 'On iPhone: tap Share, then “Add to Home Screen”.' : installEvent ? 'Opens like an app, with no browser bars.' : 'Use your browser menu and choose “Install app” or “Add to Home screen”.'}
            </p>
          </div>
          {!installed && installEvent && (
            <button type="button" onClick={install} className="shrink-0 text-sm px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg transition">
              Install
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-4">
          <div>
            <p className="text-sm font-semibold text-slate-100">Notifications on this device</p>
            <p className="text-xs text-slate-500">
              {!canPush ? (isIos && !installed ? 'On iPhone, install Relay to your home screen first, then come back here.' : 'Not available in this browser yet.') : on ? 'On. You get the same alerts as the bell; mute types from the bell’s settings.' : 'Off.'}
            </p>
          </div>
          {canPush && (
            <button
              type="button"
              disabled={busy}
              onClick={on ? turnOff : turnOn}
              className={`shrink-0 text-sm px-4 py-2 font-semibold rounded-lg transition disabled:opacity-50 ${on ? 'bg-slate-700 hover:bg-slate-600 text-slate-100 border border-white/10' : 'bg-blue-500 hover:bg-blue-400 text-white'}`}
            >
              {busy ? 'Working...' : on ? 'Turn off' : 'Turn on'}
            </button>
          )}
        </div>
        {note && <p className="text-xs text-red-300">{note}</p>}
      </div>
    </div>
  );
}
