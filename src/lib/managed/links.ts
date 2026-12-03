/** Absolute link for an email: relative app links get this deployment's own address. */
export function emailLink(link: string, base = process.env.NEXT_PUBLIC_APP_URL || 'https://relaytc.com'): string {
  return /^https?:\/\//.test(link) ? link : `${base.replace(/\/$/, '')}${link.startsWith('/') ? '' : '/'}${link}`;
}
