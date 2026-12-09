import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

// The RelayManaged public site (the original pages: Home, How It Works, Coordinators, Careers, Contact).
// It exists only on the Managed brand: on relaytc.com these routes answer 404. Titles are the original site's.
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://relaymanaged.com'),
  title: { default: 'RelayManaged: transaction management, handled your way', template: '%s | RelayManaged' },
  description: 'RelayManaged connects brokerages and agents with experienced, independent transaction coordinators, from contract to closing.',
  icons: { icon: '/relay-icon.png' },
  openGraph: { type: 'website', siteName: 'RelayManaged', title: 'RelayManaged: transaction management, handled your way', description: 'RelayManaged connects brokerages and agents with experienced, independent transaction coordinators, from contract to closing.', images: [{ url: '/relay-logo.png' }] },
  twitter: { card: 'summary', title: 'RelayManaged', description: 'Vetted transaction coordinators for your files, from contract to close.' },
};

export default function ManagedSiteLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NEXT_PUBLIC_BRAND !== 'managed') notFound();
  return <div className="managed-site">{children}</div>;
}
