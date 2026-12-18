import { describe, expect, it, vi } from 'vitest';
import { deliver, type DeliveryJob } from '../packages/core/src/delivery';
import { dispatchIntakeEmails, intakeWorkerSettings } from '../packages/core/src/intake-email-worker';
import { invokeIntakeWorker } from '../apps/admin/netlify/functions/dispatch-intake-email.mjs';

const ref = 'abcdefghijklmnopqrst';
const admin = 'https://admin.example.test';
const env = {
    URL: admin, NEXT_PUBLIC_ADMIN_URL: admin,
    NEXT_PUBLIC_SUPABASE_URL: 'https://' + ref + '.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'synthetic-public-value',
    SUPABASE_SECRET_KEY: 'synthetic-server-value',
    RESEND_API_KEY: 'synthetic-resend-value',
    EMAIL_FROM: 'MahiMaps <sender@example.test>',
    OPERATIONS_EMAIL: 'operations@example.test',
    EMAIL_REPLY_TO: 'reply@example.test',
    INTAKE_EMAIL_ENABLED: 'true',
    INTAKE_EMAIL_WORKER_SECRET: 'fixture-'.padEnd(40, 'a'),
    INTAKE_EMAIL_SUPABASE_PROJECT_REF: ref,
    INTAKE_EMAIL_NOT_BEFORE: '2026-12-18T12:00:00Z',
};
const stored = '98db6e52-bb51-4680-992c-800780b6e332';
const sensitive = 'Fictional Hotel 379';
const details = { name: 'Fictional Traveller', email: 'traveller@example.test', phone: '+94770000123',
    pickup_address: sensitive, dropoff_address: 'Fictional Lodge', travel_date: '2027-11-16',
    subject: 'Fictional question', message: sensitive };
type Job = DeliveryJob & { lease_token: string; provider_reference?: string };
function messages(kind: string, reference: string) {
    const ops: Job = { id: 'operations-job', recipient: '@operations', template: 'intake_operations_email', channel: 'email',
        lease_token: 'ops-lease', payload: { kind, reference, record_id: stored, details } };
    const traveller: Job = { id: 'traveller-job', recipient: 'traveller@example.test', template: 'intake_traveller_email', channel: 'email',
        lease_token: 'traveller-lease', payload: { kind, reference } };
    return [ops, traveller] as const;
}

describe('intake email rendering and delivery, with only synthetic transport', () => {
    it.each([
        ['shared_taxi', 'REQ-123456789ABC', '/ride-requests', 'Shared Taxi request'],
        ['private_transfer', 'REQ-ABCDEF123456', '/ride-requests', 'Private Transfer request'],
        ['contact', 'ENQ-123ABC456DEF', '/contact-enquiries', 'Contact enquiry'],
    ])('sends two distinct appropriate messages for %s', async (kind, reference, section, subject) => {
        const transport = vi.fn().mockImplementation(async () => Response.json({ id: 'fake-provider-id' }));
        for (const job of messages(kind, reference)) expect((await deliver(job, env, transport)).ok).toBe(true);
        const [ops, traveller] = transport.mock.calls.map(([url, init]) => {
            expect(url).toBe('https://api.resend.com/emails');
            return { request: JSON.parse(init.body), headers: init.headers };
        });
        expect(ops.request.to).toBe(env.OPERATIONS_EMAIL);
        expect(ops.request.from).toBe(env.EMAIL_FROM);
        expect(ops.request.subject).toContain(subject);
        expect(ops.request.text).toContain(sensitive);
        expect(ops.request.text).toContain(admin + section + '?record=' + stored);
        expect(traveller.request.to).toBe('traveller@example.test');
        expect(traveller.request.reply_to).toBe(env.EMAIL_REPLY_TO);
        expect(traveller.request.text).toContain(reference);
        expect(traveller.request.text).not.toMatch(/Fictional Hotel|Fictional Lodge|Fictional Traveller|\+94770000123|2027-11-16|\?record=/);
        if (kind !== 'contact') expect(traveller.request.text).toContain('This is not a booking confirmation.');
        expect(ops.headers['Idempotency-Key']).toBe('mahimaps-operations-job');
        expect(traveller.headers['Idempotency-Key']).toBe('mahimaps-traveller-job');
    });

    it('does not mistake a malformed success for provider acceptance', async () => {
        const [job] = messages('contact', 'ENQ-123ABC456DEF');
        const result = await deliver(job, env, vi.fn().mockResolvedValue(Response.json({ received: true })));
        expect(result).toEqual({ ok: false, code: 'retry_email_unconfirmed' });
    });

    it('uses retry only for a concurrent Resend key, not an altered message', async () => {
        const [job] = messages('contact', 'ENQ-123ABC456DEF');
        const concurrent = vi.fn().mockResolvedValue(Response.json({ name: 'concurrent_idempotent_requests' }, { status: 409 }));
        const altered = vi.fn().mockResolvedValue(Response.json({ name: 'invalid_idempotent_request' }, { status: 409 }));
        expect((await deliver(job, env, concurrent)).code).toBe('retry_email_concurrent');
        expect((await deliver(job, env, altered)).code).toBe('ambiguous_email_payload_changed');
    });
});

describe('independent worker outcomes and replay safeguards', () => {
    it('retries only the failed sibling using the same body and key', async () => {
        const [ops, traveller] = messages('shared_taxi', 'REQ-123456789ABC');
        const batches = [[ops, traveller], [{ ...traveller, lease_token: 'retry-lease' }]];
        const rpc = vi.fn(async (name: string) => ({
            data: name === 'claim_intake_email_notifications' ? batches.shift() : null, error: null,
        }));
        const transport = vi.fn(async (_url: unknown, init: RequestInit) => {
            const body = JSON.parse(String(init.body));
            if (body.to === 'traveller@example.test' && batches.length) return new Response('', { status: 429 });
            return Response.json({ id: 'fake-provider-' + body.to });
        });
        expect(await dispatchIntakeEmails(rpc, env, transport)).toEqual({ processed: 2, accepted: 1, failed: 1, deferred: 0 });
        expect(await dispatchIntakeEmails(rpc, env, transport)).toEqual({ processed: 1, accepted: 1, failed: 0, deferred: 0 });
        const sends = transport.mock.calls;
        expect(sends).toHaveLength(3);
        expect(sends[2][1].body).toBe(sends[1][1].body);
        expect(sends[2][1].headers).toEqual(sends[1][1].headers);
        expect(rpc).toHaveBeenCalledWith('claim_intake_email_notifications', { not_before: '2026-12-18T12:00:00.000Z', batch_size: 4 });
        expect(rpc).toHaveBeenCalledWith('finalize_delivery', { job: traveller.id, lease: traveller.lease_token, ok: false, code: 'retry_email_429' });
    });

    it('finalizes a recorded acceptance without sending it again', async () => {
        const [ops] = messages('contact', 'ENQ-123ABC456DEF');
        const rpc = vi.fn(async (method: string) => ({
            data: method === 'claim_intake_email_notifications' ? [{ ...ops, provider_reference: 'known' }] : null, error: null,
        }));
        const transport = vi.fn();
        expect((await dispatchIntakeEmails(rpc, env, transport)).accepted).toBe(1);
        expect(transport).not.toHaveBeenCalled();
    });

    it('isolates a DB outcome failure and lets the other message finalize', async () => {
        const [ops, traveller] = messages('contact', 'ENQ-123ABC456DEF');
        const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => ({
            data: name === 'claim_intake_email_notifications' ? [ops, traveller] : null,
            error: name === 'record_delivery' && args.job === ops.id ? { message: 'Synthetic DB error' } : null,
        }));
        const transport = vi.fn().mockImplementation(() => Response.json({ id: 'fake' }));
        expect(await dispatchIntakeEmails(rpc, env, transport)).toEqual({ processed: 2, accepted: 1, failed: 0, deferred: 1 });
        expect(rpc).not.toHaveBeenCalledWith('finalize_delivery', expect.objectContaining({ job: ops.id }));
    });

    it('has no side effects for disabled, mismatched-project, or missing-cutoff settings', async () => {
        const calls = vi.fn();
        const transport = vi.fn();
        for (const config of [{ ...env, INTAKE_EMAIL_ENABLED: 'false' },
            { ...env, NEXT_PUBLIC_SUPABASE_URL: 'https://zyxwvutsrqponmlkjihg.supabase.co' },
            { ...env, INTAKE_EMAIL_NOT_BEFORE: '' }]) {
            expect(intakeWorkerSettings(config)).toBeNull();
            await expect(dispatchIntakeEmails(calls, config, transport)).rejects.toThrow('not configured');
        }
        expect(calls).not.toHaveBeenCalled();
        expect(transport).not.toHaveBeenCalled();
    });

    it('the native schedule is a no-op unless enabled and calls only its own Admin origin', async () => {
        const transport = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
        await invokeIntakeWorker({ ...env, INTAKE_EMAIL_ENABLED: 'false' }, transport);
        await expect(invokeIntakeWorker({ ...env, URL: 'https://different-site.example.test' }, transport)).rejects.toThrow('not configured');
        expect(transport).not.toHaveBeenCalled();
        await invokeIntakeWorker(env, transport);
        expect(transport).toHaveBeenCalledOnce();
        const [url, options] = transport.mock.calls[0];
        expect(url.href).toBe(admin + '/api/intake-email-worker');
        expect(options).toMatchObject({ method: 'POST', redirect: 'error' });
    });
});
