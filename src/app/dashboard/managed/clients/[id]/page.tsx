'use client';
import { use } from 'react';
import ClientProfile from '@/components/managed/ClientProfile';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ClientProfile id={id} />;
}
