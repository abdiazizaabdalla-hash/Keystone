import { notFound } from 'next/navigation';

// The RelayManaged public pages. They exist only on the Managed brand: on relaytc.com these routes answer 404.
export default function ManagedSiteLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NEXT_PUBLIC_BRAND !== 'managed') notFound();
  return <>{children}</>;
}
