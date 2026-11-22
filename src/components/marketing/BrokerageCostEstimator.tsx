'use client';

import { useState } from 'react';
import { BROKERAGE_PRICING, TALK_TO_US_ABOVE_AGENTS, cheaperTier, dollars } from '@/lib/brokeragePricing';

// "What will it cost for my office?" Reads the same numbers as the rest of the site, so it cannot drift from them.
// An estimate of the recurring price. During the pilot nothing is charged. The owner is not counted as an agent.
export default function BrokerageCostEstimator() {
  const [raw, setRaw] = useState('20');
  const n = Math.max(1, Math.min(1000, Math.floor(Number(raw)) || 1));
  const { tier, basic, pro, saving } = cheaperTier(n);
  const each = (total: number) => `$${(total / n).toFixed(2)} per agent`;
  const note =
    n > TALK_TO_US_ABOVE_AGENTS
      ? 'For an office this size, contact us and we will work out the right plan with you.'
      : saving === 0
        ? 'At this size the two plans cost the same, so Pro gives you more for the money.'
        : tier === 'pro'
          ? `Pro costs $${saving} a month less than Basic at this size, and gives every agent a Pro workspace.`
          : `Basic costs $${saving} a month less. Pro adds $${BROKERAGE_PRICING.pro.extraAgent - BROKERAGE_PRICING.basic.extraAgent} per extra agent for the Pro workspace each agent gets.`;
  const cell = (label: string, total: number, best: boolean) => (
    <div className={`rounded-xl border p-4 ${best ? 'border-blue-500 bg-slate-700' : 'border-slate-700 bg-slate-800/60'}`}>
      <p className="text-sm text-slate-400">{label}</p>
      <p className="text-3xl font-display font-semibold text-slate-100">{dollars(total)}<span className="text-sm text-slate-400 ml-1">a month</span></p>
      <p className="text-xs text-slate-400 mt-1">{each(total)}</p>
    </div>
  );
  return (
    <div className="mt-8 rounded-2xl border border-slate-700 bg-slate-800/40 p-6">
      <h3 className="font-display text-xl font-semibold text-slate-100 mb-1">What will it cost for my office?</h3>
      <p className="text-sm text-slate-400 mb-4">Enter how many agents you have. You are not counted. Estimate of the recurring price; the 30-day pilot is free.</p>
      <label className="flex items-center gap-3 mb-4 text-sm text-slate-300">
        Agents
        <input
          type="number"
          min={1}
          max={1000}
          inputMode="numeric"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          className="w-24 rounded-lg bg-slate-900/60 border border-slate-600 px-3 py-2 text-slate-100 focus:border-blue-500 focus:outline-none"
        />
      </label>
      <div className="grid sm:grid-cols-2 gap-4">
        {cell('Brokerage Basic', basic, tier === 'basic')}
        {cell('Brokerage Pro', pro, tier === 'pro')}
      </div>
      <p className="text-sm text-slate-300 mt-4">{note}</p>
    </div>
  );
}
