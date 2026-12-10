export interface Step { id: string; title: string; hint: string; href: string; done: boolean; action?: 'sign' }
export interface Prof { avatarUrl?: string; fullName: string; businessName: string; phone: string; coordinator: { bio: string; years: number } | null }

// First-run setup, different for each kind of account. Agents and brokerages get ready to hand off a file; coordinators get ready to receive them.
export function setupSteps(kind: 'agent' | 'coordinator', p: Prof, opts: { hasFiles: boolean; approved: boolean; signed?: boolean; capacity?: number }): Step[] {
  const missing = [!p.fullName && 'name', !p.phone && 'phone', kind === 'agent' ? !p.businessName && 'brokerage' : !p.coordinator?.bio && 'short bio'].filter(Boolean) as string[];
  const profileDone = missing.length === 0;
  const left = missing.length ? `Still needed: ${missing.join(', ')}.` : '';
  if (kind === 'agent') return [
    { id: 'profile', title: 'Add your name, phone and brokerage', hint: left || 'Your coordinator sees this when you are matched.', href: '/dashboard/managed/profile', done: profileDone },
    { id: 'photo', title: 'Add a profile photo', hint: 'Agents with a photo get a warmer first message.', href: '/dashboard/managed/profile', done: Boolean(p.avatarUrl) },
    { id: 'file', title: 'Hand off your first file', hint: 'Upload the contract. We read it and send it to a vetted coordinator.', href: '/dashboard/managed', done: opts.hasFiles },
  ];
  return [
    { id: 'profile', title: 'Finish your profile', hint: left || 'Business name, phone, years of experience and a short bio.', href: '/dashboard/managed/profile', done: profileDone },
    { id: 'photo', title: 'Add a profile photo', hint: 'Agents see it when you are matched.', href: '/dashboard/managed/profile', done: Boolean(p.avatarUrl) },
    { id: 'agreement', title: 'Sign the coordinator agreement', hint: opts.approved ? `Read and sign once. After that you are offered files automatically, up to ${opts.capacity ?? 5} a month (change the limit or pause any time on your home page).` : 'Available once you are approved.', href: '/dashboard/managed', done: opts.approved && Boolean(opts.signed), ...(opts.approved ? { action: 'sign' as const } : {}) },
  ];
}

