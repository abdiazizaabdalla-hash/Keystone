'use client';
import { notFound } from 'next/navigation';
import ManagedAdmin from '@/components/managed/ManagedAdmin';
import { isFeatureOnClient } from '@/lib/features';

// The routes behind this page answer 404 to anyone who is not a platform admin, so a non-admin sees nothing here.
export default function ManagedAdminPage() {
  if (!isFeatureOnClient('managed')) notFound();
  return <ManagedAdmin />;
}
