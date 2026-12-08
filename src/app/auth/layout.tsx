import { isManagedBrand } from '@/lib/brand';

export const metadata = { title: isManagedBrand ? 'Sign in | RelayManaged' : 'Sign in | Relay' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
