import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';
import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import type { Role } from './validation';
export const configured = () => !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
export async function db() {
    if (!configured())
        throw new AppError('The booking service is awaiting configuration. Please contact MahiMaps directly.', 503);
    const jar = await cookies();
    return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { cookies: { getAll: () => jar.getAll(), setAll: values => { try {
                values.forEach(({ name, value, options }) => jar.set(name, value, { ...options, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' }));
            }
            catch { /* Server Components cannot persist refresh cookies; proxy refreshes first. */ } } } });
}
export function privileged() {
    if (!configured() || !process.env.SUPABASE_SECRET_KEY)
        throw new AppError('Service configuration is incomplete', 503);
    return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}
export class AppError extends Error {
    constructor(message: string, public status = 400) { super(message); }
}
export async function user() { const client = await db(); const { data, error } = await client.auth.getUser(); if (error || !data.user)
    throw new AppError('Please sign in to continue.', 401); return { client, user: data.user }; }
export async function admin(allowed: readonly Role[] = ['owner', 'operations', 'support', 'content', 'finance']) {
    const session = await user();
    const { data: level, error: levelError } = await session.client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (levelError || level?.currentLevel !== 'aal2')
        throw new AppError('Administrator MFA verification is required.', 403);
    const { data, error } = await session.client.from('admin_profiles').select('role,active').eq('id', session.user.id).single();
    if (error || !data?.active || !allowed.includes(data.role))
        throw new AppError('You do not have permission for this action.', 403);
    return { ...session, role: data.role as Role };
}
export async function sameOrigin(request: Request) {if(request.headers.get('content-type')?.includes('application/json')&&Number(request.headers.get('content-length'))>524288)throw new AppError('Request is too large',413); const h = await headers(); const origin = request.headers.get('origin'); const expected = new URL(request.url).origin; if (!origin || origin !== expected || h.get('sec-fetch-site') === 'cross-site')
    throw new AppError('Invalid request origin.', 403); }
function rateLimitClientAddress(request: Request) {
    const proxy = process.env.MAHIMAPS_RATE_LIMIT_PROXY;
    if (proxy === 'netlify') {
        // Netlify's ingress provides a single client IP to the function.
        const address = request.headers.get('x-nf-client-connection-ip')?.trim();
        if (!address || !isIP(address))
            throw new AppError('Abuse protection is unavailable. Please try again later.', 503);
        return address;
    }
    if (proxy)
        throw new AppError('Abuse protection is unavailable. Please try again later.', 503);
    return request.headers.get('x-vercel-forwarded-for') ?? request.headers.get('x-forwarded-for') ?? 'local';
}
export async function rateLimit(request: Request, name: string, limit = 10) {
    const address = rateLimitClientAddress(request);
    const key = createHash('sha256').update(name + ':' + address).digest('hex');
    const { data, error } = await privileged().rpc('check_rate_limit', { bucket: key, max_count: limit, window_seconds: 3600 });
    if (error)
        throw new AppError('Abuse protection is unavailable. Please try again later.', 503);
    if (!data)
        throw new AppError('Too many requests. Please try again later.', 429);
}
export async function captcha(token: string) { if (!process.env.TURNSTILE_SECRET_KEY)
    throw new AppError('Abuse protection is awaiting configuration.', 503); const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: token }) }); const result = await response.json(); if (!result.success)
    throw new AppError('Please complete the security check.', 400); }
export function failure(error: unknown) { if (error instanceof AppError)
    return Response.json({ error: error.message }, { status: error.status }); if (error && typeof error === 'object' && 'issues' in error)
    return Response.json({ error: 'Please check the submitted fields.', issues: error.issues }, { status: 422 }); console.error('Server operation failed', error instanceof Error ? error.message : 'database error'); return Response.json({ error: 'The operation could not be completed. Please refresh and try again.' }, { status: 400 }); }
export async function rpc(name: string, args: Record<string, unknown>) { const { client } = await user(); const { data, error } = await client.rpc(name, args); if (error)
    throw new AppError(error.code === '42501' ? 'Permission denied.' : error.message.replace(/\n/g, ' ').slice(0, 180), error.code === '42501' ? 403 : 409); return data; }
