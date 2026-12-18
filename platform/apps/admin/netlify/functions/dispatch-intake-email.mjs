export const config = { schedule: '*/5 * * * *' };

function httpsOrigin(value) {
    if (!value) return null;
    try {
        const link = new URL(value);
        return link.protocol === 'https:' && !link.username && !link.password && !link.port
            && link.pathname === '/' && !link.search && !link.hash ? link.origin : null;
    } catch { return null; }
}

export async function invokeIntakeWorker(env, transport = fetch) {
    if (env.INTAKE_EMAIL_ENABLED !== 'true') return { enabled: false };
    // The Netlify runtime supplies URL for this site. Never send the bearer to another site.
    const origin = httpsOrigin(env.URL);
    const secret = env.INTAKE_EMAIL_WORKER_SECRET;
    if (!origin || origin !== httpsOrigin(env.NEXT_PUBLIC_ADMIN_URL) || !secret || !/^[A-Za-z0-9_-]{32,128}$/.test(secret))
        throw new Error('Admin intake email scheduler is not configured for this site.');
    const response = await transport(new URL('/api/intake-email-worker', origin), {
        method: 'POST', headers: { Authorization: 'Bearer ' + secret }, redirect: 'error',
        signal: AbortSignal.timeout(22_000),
    });
    if (!response.ok) throw new Error('Admin intake email worker did not accept scheduled dispatch.');
    return { enabled: true };
}

export default async function dispatchIntakeEmail() {
    await invokeIntakeWorker(process.env);
    return new Response(null, { status: 204 });
}
