import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimit, sameOrigin } from '../packages/core/src/server.ts';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), headers: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: mocks.headers, cookies: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({
    createClient: vi.fn(() => ({ rpc: mocks.rpc })),
}));

const bucket = (operation: string, ip: string) =>
    createHash('sha256').update(operation + ':' + ip).digest('hex');

function submission(url: string, requestHeaders: Record<string, string>) {
    const request = new Request(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: new URL(url).origin, 'sec-fetch-site': 'same-origin', ...requestHeaders },
        body: '{}',
    });
    mocks.headers.mockResolvedValue(request.headers);
    return request;
}

beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://staging.example.test');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'test-public-value-only');
    vi.stubEnv('SUPABASE_SECRET_KEY', 'test-server-value-only');
    mocks.rpc.mockReset().mockResolvedValue({ data: true, error: null });
});
afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
});

describe('normal hosted write requests', () => {
    it.each(['192.0.2.20', '2001:db8::20'])('keeps the Netlify enquiry quota for %s', async (ip) => {
        vi.stubEnv('MAHIMAPS_RATE_LIMIT_PROXY', 'netlify');
        const request = submission('https://customer-preview.example.test/api/enquiries', {
            'x-nf-client-connection-ip': ip,
        });
        await sameOrigin(request);
        await rateLimit(request, 'enquiry', 5);
        expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('check_rate_limit', {
            bucket: bucket('enquiry', ip), max_count: 5, window_seconds: 3600,
        });
    });

    it('preserves the existing Netlify Admin origin check for a normal write', async () => {
        const request = submission('https://admin-preview.example.test/api/manage', {});
        await expect(sameOrigin(request)).resolves.toBeUndefined();
    });

    it('keeps the current Vercel quota key when no proxy is configured', async () => {
        vi.stubEnv('MAHIMAPS_RATE_LIMIT_PROXY', undefined);
        const request = submission('https://customer-preview.example.test/api/account/link', {
            'x-vercel-forwarded-for': '198.51.100.40',
        });
        await sameOrigin(request);
        await rateLimit(request, 'contact-link-send', 6);
        expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('check_rate_limit', {
            bucket: bucket('contact-link-send', '198.51.100.40'), max_count: 6, window_seconds: 3600,
        });
    });
});
