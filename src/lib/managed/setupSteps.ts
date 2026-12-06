export interface Step { id: string; title: string; hint: string; href: string; done: boolean }
export interface Prof { avatarUrl?: string; fullName: string; businessName: string; phone: string; coordinator: { bio: string; years: number } | null }

// First-run setup, different for each kind of account. Agents and brokerages get ready to hand off a file; coordinators get ready to receive them.
export function setupSteps(kind: 'agent' | 'coordinator', p: Prof, opts: { hasFiles: boolean; approved: boolean }): Step[] {
  const profileDone = Boolean(p.fullName && p.phone && (kind === 'agent' ? p.businessName : p.coordinator?.bio));
  if (kind === 'agent') return [
    { id: 'profile', title: 'Add your name, phone and brokerage', hint: 'Your coordinator sees this when you are matched.', href: '/dashboard/managed/profile', done: profileDone },
    { id: 'photo', title: 'Add a profile photo', hint: 'Agents with a photo get a warmer first message.', href: '/dashboard/managed/profile', done: Boolean(p.avatarUrl) },
    { id: 'file', title: 'Hand off your first file', hint: 'Upload the contract. We read it and send it to a vetted coordinator.', href: '/dashboard/managed', done: opts.hasFiles },
  ];
  return [
    { id: 'profile', title: 'Finish your profile', hint: 'Business name, phone, years of experience and a short bio.', href: '/dashboard/managed/profile', done: profileDone },
    { id: 'photo', title: 'Add a profile photo', hint: 'Agents see it when you are matched.', href: '/dashboard/managed/profile', done: Boolean(p.avatarUrl) },
    { id: 'capacity', title: 'Set how many files you take a month', hint: opts.approved ? 'Change it any time on this page.' : 'You can change this once you are approved.', href: '/dashboard/managed', done: opts.approved },
    { id: 'calendar', title: 'Connect your calendar', hint: 'Accepted files put their dates on it.', href: '/dashboard/settings?tab=connections', done: false },
  ];
}

