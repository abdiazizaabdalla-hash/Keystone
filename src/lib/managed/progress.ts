// "What's new" on the home screen: compares each file's stage with the last time this person looked, and finds closings to celebrate.
// Pure, so it is tested directly. The browser keeps the last-seen map; nothing here touches storage.
import { STAGES, stageIndex, type JourneyFile } from './journey';

export interface ProgressFile { id: string; label: string; role: 'client' | 'coordinator'; journey: JourneyFile; href: string }
export type Seen = Record<string, number>;
export interface Change { id: string; label: string; href: string; text: string }

const clientText = ['Sent', 'A coordinator accepted it', 'The file is set up', 'Your coordinator is working it', 'Please confirm the work is complete', 'Complete'];
const coordText = ['A new offer', 'You accepted it', 'The agent approved the setup', 'It is in progress', 'Complete: waiting on confirmations', 'Complete and paid out'];

export function stageOf(f: ProgressFile): number { return stageIndex(f.journey); }

/** Files that moved forward since last time. With no history yet (first visit), nothing is reported as new. */
export function changesSince(files: ProgressFile[], seen: Seen | null): Change[] {
  if (!seen) return [];
  const out: Change[] = [];
  for (const f of files) {
    const now = stageOf(f);
    if (f.journey.status === 'closed' || f.journey.status === 'cancelled') continue; // closings are celebrated separately
    const before = seen[f.id];
    if (before === undefined) { out.push({ id: f.id, label: f.label, href: f.href, text: f.role === 'client' ? 'Sent to RelayManaged' : 'New file added to your account' }); continue; }
    if (now > before) out.push({ id: f.id, label: f.label, href: f.href, text: `Moved to ${STAGES[now]}: ${(f.role === 'client' ? clientText : coordText)[now]}` });
  }
  return out;
}

export const snapshot = (files: ProgressFile[]): Seen => Object.fromEntries(files.map((f) => [f.id, stageOf(f)]));

/** Closed files this person has not yet been congratulated on, newest limited to a few. */
export function toCelebrate(files: ProgressFile[], acknowledged: string[], limit = 3): ProgressFile[] {
  return files.filter((f) => f.journey.status === 'closed' && !acknowledged.includes(f.id)).slice(0, limit);
}
