import { notFound } from 'next/navigation';
import { isManagedBrand } from '@/lib/brand';
import LinkManagedClient from '@/components/LinkManagedClient';

export const metadata = { title: 'Link RelayManaged | Relay', robots: { index: false } };

// relaytc.com: where a coordinator lands from RelayManaged to link their two accounts.
export default function LinkManagedPage() {
  if (isManagedBrand) notFound();
  return <LinkManagedClient />;
}
