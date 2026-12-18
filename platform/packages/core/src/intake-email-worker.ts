import { deliver, deliverIntakeSmoke, type DeliveryJob, type DeliveryResult } from './delivery';
import { configuredIntakeEmail, configuredIntakeSmokeMail, httpsOrigin, intakeSmokeMessage, isIntakeEmailTemplate } from './intake-email';

export const intakeBatchSize = 4;
type Claim = DeliveryJob & { lease_token: string; provider_reference?: string | null };
type Rpc = (functionName: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

function intakeRuntimeOrigin(env: NodeJS.ProcessEnv) {
    const origin = httpsOrigin(env.NEXT_PUBLIC_ADMIN_URL), ref = env.INTAKE_EMAIL_SUPABASE_PROJECT_REF;
    if (!origin || httpsOrigin(env.URL) !== origin
        || !ref || !/^[a-z0-9]{20}$/.test(ref) || httpsOrigin(env.NEXT_PUBLIC_SUPABASE_URL) !== 'https://' + ref + '.supabase.co'
        || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || !env.SUPABASE_SECRET_KEY) return null;
    return origin;
}

export function intakeWorkerSettings(env: NodeJS.ProcessEnv) {
    const origin = intakeRuntimeOrigin(env);
    const start = env.INTAKE_EMAIL_NOT_BEFORE, secret = env.INTAKE_EMAIL_WORKER_SECRET;
    if (env.INTAKE_EMAIL_ENABLED !== 'true' || !origin
        || !start || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(start)
        || !secret || !/^[a-zA-Z0-9_-]{32,128}$/.test(secret) || !configuredIntakeEmail(env))
        return null;
    const date = new Date(start);
    if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 19) !== start.slice(0, 19)) return null;
    return { origin, secret, notBefore: date.toISOString() };
}

export function intakeSmokeWorkerSettings(env: NodeJS.ProcessEnv) {
    const origin = intakeRuntimeOrigin(env), scope = configuredIntakeSmokeMail(env);
    const secret = env.INTAKE_EMAIL_SMOKE_WORKER_SECRET;
    if (!origin || !scope || !secret || !/^[A-Za-z0-9_-]{32,128}$/.test(secret)
        || secret === env.INTAKE_EMAIL_WORKER_SECRET || secret === env.CRON_SECRET) return null;
    return { ...scope, origin, secret };
}

function intakeClaim(data: unknown, max: number): Claim[] {
    if (!Array.isArray(data) || data.length > max) throw new Error('Invalid intake email claim.');
    const jobs = data as Claim[];
    if (jobs.some(job => !job || job.channel !== 'email' || !isIntakeEmailTemplate(job.template)
        || typeof job.id !== 'string' || typeof job.lease_token !== 'string'))
        throw new Error('Invalid intake email claim.');
    return jobs;
}

export async function dispatchIntakeEmails(rpc: Rpc, env: NodeJS.ProcessEnv, transport: typeof fetch = fetch) {
    const settings = intakeWorkerSettings(env);
    if (!settings) throw new Error('Intake email is not configured.');
    const claim = await rpc('claim_intake_email_notifications', { not_before: settings.notBefore, batch_size: intakeBatchSize });
    if (claim.error) throw new Error('Intake emails could not be claimed.');
    const jobs = intakeClaim(claim.data, intakeBatchSize);
    if (jobs.some(job => job.payload?.smoke_test === true)) throw new Error('Invalid intake email claim.');
    return dispatchClaimedIntake(jobs, rpc, job => deliver(job, env, transport));
}

export async function dispatchIntakeEmailSmoke(rpc: Rpc, env: NodeJS.ProcessEnv, transport: typeof fetch = fetch) {
    const settings = intakeSmokeWorkerSettings(env);
    if (!settings) throw new Error('Intake email smoke is not configured.');
    const claim = await rpc('claim_intake_email_smoke', {
        smoke_reference: settings.reference, smoke_traveller: settings.traveller,
    });
    if (claim.error) throw new Error('Intake email smoke could not be claimed.');
    const jobs = intakeClaim(claim.data, 2);
    const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
    if (jobs.length !== 0 && (jobs.length !== 2 || new Set(jobs.map(job => job.template)).size !== 2
        || new Set(jobs.map(job => job.id)).size !== 2
        || jobs.some(job => !uuid.test(job.id) || !uuid.test(job.lease_token)
            || job.provider_reference != null || !intakeSmokeMessage(job, settings))))
        throw new Error('Invalid intake email smoke claim.');
    return dispatchClaimedIntake(jobs, rpc, job => deliverIntakeSmoke(job, env, transport));
}

async function dispatchClaimedIntake(jobs: Claim[], rpc: Rpc, send: (job: Claim) => Promise<DeliveryResult>) {
    const outcomes = await Promise.allSettled(jobs.map(async job => {
        const lease = { job: job.id, lease: job.lease_token };
        const result = job.provider_reference
            ? { ok: true, code: 'accepted', reference: job.provider_reference, status: 'accepted' }
            : await send(job);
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
