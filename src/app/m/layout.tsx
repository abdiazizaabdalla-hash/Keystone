import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

// The RelayManaged public site (the original pages: Home, How It Works, Coordinators, Careers, Contact).
// It exists only on the Managed brand: on relaytc.com these routes answer 404. Titles are the original site's.
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://relaymanaged.com'),
  title: { default: 'RelayManaged: transaction management, handled your way', template: '%s | RelayManaged' },
  description: 'RelayManaged connects brokerages and agents with experienced, independent transaction coordinators, from contract to closing.',
  icons: { icon: '/relay-icon.png' },
  openGraph: { type: 'website', siteName: 'RelayManaged', title: 'RelayManaged: transaction management, handled your way', description: 'RelayManaged connects brokerages and agents with experienced, independent transaction coordinators, from contract to closing.', images: [{ url: '/managed-og.png', width: 1200, height: 627, alt: 'RelayManaged' }] },
  twitter: { card: 'summary_large_image', title: 'RelayManaged', description: 'Vetted transaction coordinators for your files, from contract to close.', images: ['/managed-og.png'] },
};

export default function ManagedSiteLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NEXT_PUBLIC_BRAND !== 'managed') notFound();
  return <div className="managed-site">{children}</div>;
}
