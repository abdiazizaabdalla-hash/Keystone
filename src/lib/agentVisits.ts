import { after } from 'next/server';
import { supabaseServer } from './supabase';

// Remembers when an invited agent opens their dashboard (transactionId null) or one of their deals (see add-agent-visits.sql),
// so the Admin panel can show whether agents are really using the portal. One row per agent per place every 10 minutes at most.
// Never throws and never slows the request down: it runs after the response is sent, and does nothing if the table is missing.

const THROTTLE_MS = 10 * 60 * 1000;

export async function recordAgentVisit(agentUserId: string, transactionId: string | null): Promise<void> {
  try {
    const since = new Date(Date.now() - THROTTLE_MS).toISOString();
    let q = supabaseServer.from('agent_visits').select('id').eq('agent_user_id', agentUserId).gte('created_at', since).limit(1);
    q = transactionId ? q.eq('transaction_id', transactionId) : q.is('transaction_id', null);
    const { data, error } = await q;
    if (error) return;
    if (data && data.length > 0) return;
    await supabaseServer.from('agent_visits').insert({ agent_user_id: agentUserId, transaction_id: transactionId });
  } catch {
    // Visit tracking must never break the portal.
  }
}

export function queueAgentVisit(agentUserId: string, transactionId: string | null): void {
  try {
    after(() => recordAgentVisit(agentUserId, transactionId));
  } catch {
    // `after` only runs inside a request.
  }
}
