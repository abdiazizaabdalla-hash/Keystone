'use client';
import { notFound } from 'next/navigation';
import ManagedHome from '@/components/managed/ManagedHome';
import { isFeatureOnClient } from '@/lib/features';

export default function ManagedPage() {
  if (!isFeatureOnClient('managed')) notFound();
  return <ManagedHome />;
}
