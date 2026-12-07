// The RelayManaged "journey": the same six stages for every file, and what the person looking at it should do next.
// Pure functions (no database), so the home screen, the file panel and the tests all agree.

// A file is started first (Relay's own forms, with the contract or listing agreement uploaded), then SENT to a coordinator.
export const STAGES = ['Sent', 'Matched', 'Set up', 'In progress', 'Closing', 'Paid'] as const;
export type Stage = (typeof STAGES)[number];

export interface JourneyFile {
  status: string;            // managed_requests.status
  hasCoordinator: boolean;
  hasFile: boolean;          // the transaction or listing exists
  setupApproved: boolean;
  held?: boolean;            // put on hold by either side
}
export type Viewer = 'client' | 'coordinator';

/** 0..5 = index into STAGES of the stage the file is in now. */
export function stageIndex(f: JourneyFile): number {
  if (f.status === 'closed') return 5;
  if (f.status === 'awaiting_confirmation') return 4;
  if (!f.hasCoordinator) return 0;
  if (!f.hasFile || !f.setupApproved) return f.hasFile ? 2 : 1;
  return 3;
}

export interface NextStep { label: string; tone: 'action' | 'waiting' | 'done' | 'problem'; cta?: 'upload' | 'approve' | 'confirm' | 'open' }

/** The one thing to do (or the one thing being waited on) for this person. */
export function nextStep(f: JourneyFile, who: Viewer): NextStep {
  if (f.status === 'cancelled') return { label: 'This request was cancelled.', tone: 'done' };
  if (f.status === 'unfilled') return { label: who === 'client' ? 'No coordinator was available. RelayManaged is looking into it.' : 'Waiting on RelayManaged.', tone: 'problem' };
  if (f.status === 'closed') return { label: who === 'client' ? 'Closed. Thank you.' : 'Closed and paid out.', tone: 'done' };
  if (f.held && f.status !== 'closed') return { label: 'On hold. Resume it when it is moving again.', tone: 'waiting' };
  if (f.status === 'awaiting_confirmation') return { label: who === 'client' ? 'Confirm the closing so your coordinator can be paid.' : 'Waiting for the client to confirm the closing.', tone: who === 'client' ? 'action' : 'waiting', cta: who === 'client' ? 'confirm' : undefined };
  if (!f.hasCoordinator) return { label: who === 'client' ? 'Sent. Waiting for a coordinator to accept, usually within a few hours.' : 'Open offer.', tone: 'waiting' };
  if (!f.hasFile) return { label: who === 'client' ? 'A coordinator accepted. Create the file to continue.' : 'Waiting for the client to create the file.', tone: who === 'client' ? 'action' : 'waiting', cta: who === 'client' ? 'upload' : undefined };
  // A coordinator's newly accepted file shows up in their next steps right away: review it and put its dates on their calendar.
  if (!f.setupApproved) return who === 'client'
    ? { label: 'Check the file and tap "Everything looks good".', tone: 'action', cta: 'approve' }
    : { label: 'New file. Review it and add its dates to your calendar.', tone: 'action', cta: 'open' };
  return { label: who === 'client' ? 'Your coordinator is working the file.' : 'Work the checklist and keep the client updated.', tone: who === 'client' ? 'waiting' : 'action', cta: 'open' };
}

export const NEEDS_ACTION = (f: JourneyFile, who: Viewer) => nextStep(f, who).tone === 'action' && f.status !== 'closed';
