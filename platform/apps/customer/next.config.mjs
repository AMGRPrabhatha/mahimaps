import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const config = {
  outputFileTracingRoot: path.resolve(here, '../..'),
  transpilePackages: ['@mahimaps/core'],
  poweredByHeader: false,
  devIndicators: false,
  images: { remotePatterns: [...(process.env.NEXT_PUBLIC_SUPABASE_URL ? [{ protocol: 'https', hostname: new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname, pathname: '/storage/v1/object/public/website-media/**' }] : []),...(process.env.PUBLIC_IMAGE_HOSTS||'').split(',').map(s=>s.trim()).filter(Boolean).map(hostname=>({protocol:'https',hostname}))] },
  async headers() { return [{ source: '/(.*)', headers: [
    {key:'X-Content-Type-Options',value:'nosniff'}, {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
    {key:'X-Frame-Options',value:'DENY'}, {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
    {key:'Strict-Transport-Security',value:'max-age=31536000; includeSubDomains'},
  ]}] }
};
export default async function nextConfig(phase) {
  if(process.env.MAHIMAPS_LOCAL_TESTING!=='1')return config;
  // Explicit local launcher only. A production/hosted build must never load test adapters.
  if(phase!=='phase-development-server')throw new Error('Local Testing Mode cannot run in a build or production server.');
  const {configureLocalTesting}=await import('../../dev/local-testing/next-config.mjs');
  return configureLocalTesting(config);
}
