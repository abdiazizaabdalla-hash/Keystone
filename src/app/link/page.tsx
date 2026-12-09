import { notFound } from 'next/navigation';
import { isManagedBrand } from '@/lib/brand';
import LinkClient from '@/components/managed/LinkClient';

export const metadata = { title: 'Hand off a file | RelayManaged', robots: { index: false } };

// Where a hand-off from relaytc.com lands. RelayManaged only.
export default function LinkPage() {
  if (!isManagedBrand) notFound();
  return <LinkClient />;
}
