'use client';
import { use } from 'react';
import CoordinatorProfile from '@/components/managed/CoordinatorProfile';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <CoordinatorProfile id={id} />;
}
