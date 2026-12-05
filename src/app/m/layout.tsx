import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

// The RelayManaged public site (the original pages: Home, How It Works, Coordinators, Careers, Contact).
// It exists only on the Managed brand: on relaytc.com these routes answer 404. Titles are the original site's.
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://relaymanaged.com'),
  title: { default: 'RelayManaged: transaction management, handled your way', template: '%s | RelayManaged' },
  description: 'Manage transactions yourself with Relay software, or have an experienced transaction coordinator handle the details. One platform, two ways to manage.',
  icons: { icon: '/relay-icon.png' },
};

export default function ManagedSiteLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NEXT_PUBLIC_BRAND !== 'managed') notFound();
  return <div className="managed-site">{children}</div>;
}
