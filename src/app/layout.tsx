import type { Metadata, Viewport } from 'next';
import './globals.css';
import SiteAnalytics from '@/components/SiteAnalytics';
import GlobalFileDrop from '@/components/GlobalFileDrop';
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister';

const managed = process.env.NEXT_PUBLIC_BRAND === 'managed';

export const metadata: Metadata = managed ? {
  title: 'RelayManaged: transaction coordination, handled',
  manifest: '/managed.webmanifest',
  appleWebApp: { capable: true, title: 'RelayManaged', statusBarStyle: 'default' },
  icons: { icon: '/relay-icon.png', apple: '/icons/apple-touch-icon.png' },
  description: 'Hand your transactions and listings to an experienced, vetted transaction coordinator, and follow every file to closing.',
} : {
  title: 'Relay - Transactions, listings and brokerage oversight in one platform',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Relay', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  description: 'Manage every real estate transaction from contract to closing: contract intake, checklists, documents, e-signature, invoicing and client portals for agents, coordinators, teams and brokerages.',
};

export const viewport: Viewport = { themeColor: managed ? '#ffffff' : '#0b1530' };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-brand={process.env.NEXT_PUBLIC_BRAND === 'managed' ? 'managed' : undefined}>
      <body className="app-bg text-slate-100">
        {children}
        <SiteAnalytics />
        <GlobalFileDrop />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
