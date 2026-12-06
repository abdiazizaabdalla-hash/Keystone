'use client';
import { notFound } from 'next/navigation';
import ManagedPayments from '@/components/managed/ManagedPayments';
import { isFeatureOnClient } from '@/lib/features';

export default function ManagedPaymentsPage() {
  if (!isFeatureOnClient('managed')) notFound();
  return <ManagedPayments />;
}
