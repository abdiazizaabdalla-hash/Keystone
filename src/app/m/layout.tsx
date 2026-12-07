import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

// The RelayManaged public site (the original pages: Home, How It Works, Coordinators, Careers, Contact).
// It exists only on the Managed brand: on relaytc.com these routes answer 404. Titles are the original site's.
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://relaymanaged.com'),
  title: { default: 'RelayManaged: transaction management, handled your way', template: '%s | RelayManaged' },
  description: 'Hand your transactions and listings to an experienced, vetted transaction coordinator, and follow every file to closing.',
  icons: { icon: '/relay-icon.png' },
};

export default function ManagedSiteLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NEXT_PUBLIC_BRAND !== 'managed') notFound();
  return <div className="managed-site">{children}</div>;
}
