'use client';
import { use } from 'react';
import ClosedPayout from '@/components/managed/ClosedPayout';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ClosedPayout id={id} />;
}
