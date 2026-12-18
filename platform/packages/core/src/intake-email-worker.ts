import { deliver, type DeliveryJob } from './delivery';
import { configuredIntakeEmail, httpsOrigin, isIntakeEmailTemplate } from './intake-email';

export const intakeBatchSize = 4;
type Claim = DeliveryJob & { lease_token: string; provider_reference?: string | null };
type Rpc = (functionName: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

export function intakeWorkerSettings(env: NodeJS.ProcessEnv) {
    const origin = httpsOrigin(env.NEXT_PUBLIC_ADMIN_URL), ref = env.INTAKE_EMAIL_SUPABASE_PROJECT_REF;
    const start = env.INTAKE_EMAIL_NOT_BEFORE, secret = env.INTAKE_EMAIL_WORKER_SECRET;
    if (env.INTAKE_EMAIL_ENABLED !== 'true' || !origin || httpsOrigin(env.URL) !== origin
        || !ref || !/^[a-z0-9]{20}$/.test(ref) || httpsOrigin(env.NEXT_PUBLIC_SUPABASE_URL) !== 'https://' + ref + '.supabase.co'
        || !start || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(start)
        || !secret || !/^[a-zA-Z0-9_-]{32,128}$/.test(secret)
        || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || !env.SUPABASE_SECRET_KEY || !configuredIntakeEmail(env))
        return null;
    const date = new Date(start);
    if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 19) !== start.slice(0, 19)) return null;
    return { origin, secret, notBefore: date.toISOString() };
}

export async function dispatchIntakeEmails(rpc: Rpc, env: NodeJS.ProcessEnv, transport: typeof fetch = fetch) {
    const settings = intakeWorkerSettings(env);
    if (!settings) throw new Error('Intake email is not configured.');

    const claim = await rpc('claim_intake_email_notifications', { not_before: settings.notBefore, batch_size: intakeBatchSize });
    if (claim.error || !Array.isArray(claim.data) || claim.data.length > intakeBatchSize)
        throw new Error('Intake emails could not be claimed.');
    const jobs = claim.data as Claim[];
    if (jobs.some(job => !job || job.channel !== 'email' || !isIntakeEmailTemplate(job.template)
        || typeof job.id !== 'string' || typeof job.lease_token !== 'string'))
        throw new Error('Invalid intake email claim.');

    const outcomes = await Promise.allSettled(jobs.map(async job => {
        const lease = { job: job.id, lease: job.lease_token };
        const result = job.provider_reference
            ? { ok: true, code: 'accepted', reference: job.provider_reference, status: 'accepted' }
            : await deliver(job, env, transport);
        if (result.reference && !job.provider_reference) {
            const saved = await rpc('record_delivery', {
                ...lease, reference: result.reference, status: result.status ?? 'accepted',
            });
            if (saved.error) throw new Error('Could not record provider acceptance.');
        }
        const finished = await rpc('finalize_delivery', { ...lease, ok: result.ok, code: result.code });
        if (finished.error) throw new Error('Could not finalize intake email.');
        return result.ok;
    }));
    return {
        processed: jobs.length,
        accepted: outcomes.filter(outcome => outcome.status === 'fulfilled' && outcome.value).length,
        failed: outcomes.filter(outcome => outcome.status === 'fulfilled' && !outcome.value).length,
        deferred: outcomes.filter(outcome => outcome.status === 'rejected').length,
    };
}
