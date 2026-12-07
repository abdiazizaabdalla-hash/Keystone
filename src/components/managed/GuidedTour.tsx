'use client';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { btnCls } from './shared';

export type TourStep = { target: string; title: string; body: string };

const KEY = 'managed_tour_done_v1';
const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const remember = () => { try { localStorage.setItem(KEY, '1'); } catch { /* storage unavailable */ } };

// A guided tour of the real page: it dims everything else, rings the part of the screen being explained, and says what will appear there.
export default function GuidedTour({ steps, autoStart, openSignal }: { steps: TourStep[]; autoStart: boolean; openSignal: number }) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [live, setLive] = useState<TourStep[]>(steps);

  const begin = useCallback(() => {
    const present = steps.filter((s) => document.querySelector(`[data-tour="${s.target}"]`));
    if (!present.length) return;
    setLive(present); setI(0); setOpen(true);
  }, [steps]);

  useEffect(() => { if (autoStart && !seen()) { const t = setTimeout(begin, 600); return () => clearTimeout(t); } }, [autoStart, begin]);
  useEffect(() => { if (openSignal > 0) { const t = setTimeout(begin, 0); return () => clearTimeout(t); } }, [openSignal, begin]);

  const measure = useCallback(() => {
    const el = open ? document.querySelector(`[data-tour="${live[i]?.target}"]`) : null;
    setRect(el ? el.getBoundingClientRect() : null);
  }, [open, live, i]);

  useLayoutEffect(() => {
    if (!open) return;
    document.querySelector(`[data-tour="${live[i]?.target}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const t = setTimeout(measure, 350);
    window.addEventListener('resize', measure); window.addEventListener('scroll', measure, true);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [open, live, i, measure]);

  const close = () => { remember(); setOpen(false); };
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open]);

  if (!open || !live[i]) return null;
  const s = live[i]; const last = i === live.length - 1; const pad = 8;
  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Guided tour">
      {rect && <div aria-hidden className="absolute rounded-2xl pointer-events-none transition-all duration-300 ring-2 ring-[#2563eb]" style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: '0 0 0 9999px rgba(15,23,42,0.6)' }} />}
      {!rect && <div aria-hidden className="absolute inset-0 bg-slate-900/60" />}
      <div className="absolute inset-x-3 bottom-3 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[24rem] rounded-2xl bg-white shadow-2xl p-5">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#2563eb]">Step {i + 1} of {live.length}</p>
        <h3 className="text-lg font-bold text-slate-900 mt-1">{s.title}</h3>
        <p className="text-sm text-slate-600 mt-2">{s.body}</p>
        <div className="flex items-center justify-between mt-4 gap-3">
          <button className="text-sm text-slate-500 hover:text-slate-800" onClick={close}>Skip tour</button>
          <div className="flex gap-2">
            {i > 0 && <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700" onClick={() => setI(i - 1)}>Back</button>}
            <button className={btnCls} onClick={() => (last ? close() : setI(i + 1))}>{last ? 'Done' : 'Next'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
