'use client';
import { use } from 'react';
import ManagedInvoice from '@/components/managed/ManagedInvoice';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ManagedInvoice id={id} />;
}
