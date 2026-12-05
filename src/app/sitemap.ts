import type { MetadataRoute } from 'next';

const BASE_URL = 'https://www.relaytc.com';

export default function sitemap(): MetadataRoute.Sitemap {
  if (process.env.NEXT_PUBLIC_BRAND === 'managed') {
    return ['', '/for-coordinators', '/careers'].map((path) => ({ url: `https://relaymanaged.com${path}` }));
  }
  return ['', '/pricing', '/faq', '/for-tcs', '/for-agents', '/for-brokerages', '/get-started', '/terms', '/privacy', '/security'].map((path) => ({
    url: `${BASE_URL}${path}`,
  }));
}
