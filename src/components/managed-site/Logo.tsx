import Link from 'next/link';

/** The Relay mark with the RelayManaged wordmark. */
export default function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'w-11 h-11 p-2' : 'w-9 h-9 p-1.5';
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="RelayManaged home">
      <span className={`${box} bg-white rounded-lg flex items-center justify-center shadow-sm border border-slate-700`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/relay-icon.png" alt="" className="w-full h-full object-contain" />
      </span>
      <span className="font-brand font-bold text-xl tracking-tight text-slate-100">Relay<span className="text-blue-400">Managed</span></span>
    </Link>
  );
}
