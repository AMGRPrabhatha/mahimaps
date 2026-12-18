import { afterEach, describe, expect, it, vi } from 'vitest';
import { dispatchIntakeEmails, dispatchIntakeEmailSmoke, intakeSmokeWorkerSettings } from '../packages/core/src/intake-email-worker';
import { invokeIntakeWorker } from '../apps/admin/netlify/functions/dispatch-intake-email.mjs';
import { POST as smokeRoute } from '../apps/admin/app/api/intake-email-smoke/route';
import { POST as regularRoute } from '../apps/admin/app/api/intake-email-worker/route';

const routeDb = vi.hoisted(() => ({ rpc: vi.fn(), privileged: vi.fn() }));
vi.mock('@mahimaps/core/server.ts', () => ({ privileged: routeDb.privileged }));

const ref = 'abcdefghijklmnopqrst', admin = 'https://admin.example.test', reference = 'ENQ-123456789ABC';
const traveller = 'traveller@example.test', operations = 'ops@example.test';
const env = {
    URL: admin, NEXT_PUBLIC_ADMIN_URL: admin,
    NEXT_PUBLIC_SUPABASE_URL: 'https://' + ref + '.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'synthetic-public-value', SUPABASE_SECRET_KEY: 'synthetic-server-value',
    RESEND_API_KEY: 'synthetic-resend-value', EMAIL_FROM: 'MahiMaps <sender@example.test>',
    OPERATIONS_EMAIL: operations, EMAIL_REPLY_TO: operations,
    INTAKE_EMAIL_ENABLED: 'false', INTAKE_EMAIL_WORKER_SECRET: 'regular-'.padEnd(40, 'a'),
    INTAKE_EMAIL_SUPABASE_PROJECT_REF: ref, INTAKE_EMAIL_NOT_BEFORE: '2026-12-18T12:00:00Z',
    INTAKE_EMAIL_SMOKE_ENABLED: 'true', INTAKE_EMAIL_SMOKE_WORKER_SECRET: 'smoke-'.padEnd(40, 'a'),
    INTAKE_EMAIL_SMOKE_REFERENCE: reference, INTAKE_EMAIL_SMOKE_TRAVELLER_EMAIL: traveller,
    INTAKE_EMAIL_SMOKE_OPERATIONS_EMAIL: operations,
};
const fixturePrivate = 'Never copy any submitted synthetic form details into a smoke message';
const payload = { kind: 'contact', reference, smoke_test: true };
const jobs = [
    { id: '16f553ca-da1b-4d49-8398-16ffae6ec931', lease_token: 'ae229a34-aa0f-4ed9-bf83-b26a29a69d0a', channel: 'email',
        recipient: '@operations', template: 'intake_operations_email',
        payload: { ...payload, record_id: 'e038331a-7258-401a-b121-5241b90b13f4', details: { message: fixturePrivate } } },
    { id: '1c3a74cc-cfe3-413f-9b2a-c00d294095e9', lease_token: 'f1b0cb15-3f7e-41d6-b2b2-eb921a3605cd', channel: 'email',
        recipient: traveller, template: 'intake_traveller_email', payload },
] as const;
const smokeClaim = 'claim_intake_email_smoke';
function mockRpc(data: unknown) {
    return vi.fn<(name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>>()
        .mockImplementation(async name => ({
        data: name === smokeClaim || name === 'claim_intake_email_notifications' ? data : null, error: null,
    }));
}

describe('one-pair dispatch over real intake transport code and fake Resend', () => {
    it('sends only the two verbatim approved test messages with the stored leases', async () => {
        const rpc = mockRpc(jobs);
        const transport = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ id: 'fake-provider-id' }));
        expect(await dispatchIntakeEmailSmoke(rpc, env, transport)).toEqual({ processed: 2, accepted: 2, failed: 0, deferred: 0 });
        expect(rpc).toHaveBeenNthCalledWith(1, smokeClaim, { smoke_reference: reference, smoke_traveller: traveller });
        expect(transport).toHaveBeenCalledTimes(2);
        const expected = [
            { from: env.EMAIL_FROM, reply_to: operations, to: operations, subject: '[TEST] New MahiMaps contact enquiry',
                text: 'This is a delivery test. A sample contact enquiry was received. No action is needed.' },
            { from: env.EMAIL_FROM, reply_to: operations, to: traveller, subject: '[TEST] MahiMaps enquiry received',
                text: 'Thank you. We received your test enquiry. This is a delivery test only.' },
        ];
        transport.mock.calls.forEach(([url, req = {}], i) => {
            expect(url).toBe('https://api.resend.com/emails');
            expect(req.redirect).toBe('error');
            expect(JSON.parse(String(req.body))).toEqual(expected[i]);
            expect(String(req.body)).not.toContain(fixturePrivate);
            expect(req.headers).toMatchObject({ 'Idempotency-Key': 'mahimaps-' + jobs[i].id });
            expect(rpc).toHaveBeenCalledWith('record_delivery', { job: jobs[i].id, lease: jobs[i].lease_token,
                reference: 'fake-provider-id', status: 'accepted' });
            expect(rpc).toHaveBeenCalledWith('finalize_delivery', { job: jobs[i].id, lease: jobs[i].lease_token, ok: true, code: 'accepted' });
        });
        expect(rpc.mock.calls.map(([name]) => name)).not.toContain('claim_intake_email_notifications');
    });

    it('has no additional attempt if one send fails and the exact pair has already been leased', async () => {
        let claims = 0;
        const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>>()
            .mockImplementation(async method => ({
            data: method === smokeClaim ? claims++ === 0 ? jobs : [] : null, error: null,
        }));
        const transport = vi.fn<typeof fetch>().mockImplementation(async (_url, options) =>
            JSON.parse(String(options?.body)).to === traveller
                ? new Response(null, { status: 429 }) : Response.json({ id: 'fake-provider-id' }));
        expect(await dispatchIntakeEmailSmoke(rpc, env, transport)).toEqual({ processed: 2, accepted: 1, failed: 1, deferred: 0 });
        expect(await dispatchIntakeEmailSmoke(rpc, env, transport)).toEqual({ processed: 0, accepted: 0, failed: 0, deferred: 0 });
        expect(transport).toHaveBeenCalledTimes(2);
    });

    it.each([
        { INTAKE_EMAIL_ENABLED: undefined }, { INTAKE_EMAIL_ENABLED: 'true' },
        { INTAKE_EMAIL_SMOKE_ENABLED: 'false' }, { INTAKE_EMAIL_SMOKE_REFERENCE: 'REQ-123456789ABC' },
        { INTAKE_EMAIL_SMOKE_REFERENCE: '' }, { INTAKE_EMAIL_SMOKE_TRAVELLER_EMAIL: 'a@example.test, b@example.test' },
        { INTAKE_EMAIL_SMOKE_TRAVELLER_EMAIL: operations.toUpperCase() }, { EMAIL_REPLY_TO: 'alternate@example.test' },
        { INTAKE_EMAIL_SMOKE_OPERATIONS_EMAIL: 'alternate@example.test' }, { SUPABASE_SECRET_KEY: undefined },
        { URL: 'https://unexpected.example.test' }, { NEXT_PUBLIC_SUPABASE_URL: 'https://unexpected.example.test' },
        { INTAKE_EMAIL_SMOKE_WORKER_SECRET: env.INTAKE_EMAIL_WORKER_SECRET }, { CRON_SECRET: env.INTAKE_EMAIL_SMOKE_WORKER_SECRET },
    ])('fails closed for missing/inconsistent settings %o', async patch => {
        const impossible = { ...env, ...patch };
        const rpc = mockRpc(null), transport = vi.fn();
        expect(intakeSmokeWorkerSettings(impossible)).toBeNull();
        await expect(dispatchIntakeEmailSmoke(rpc, impossible, transport)).rejects.toThrow('not configured');
        expect(rpc).not.toHaveBeenCalled();
        expect(transport).not.toHaveBeenCalled();
    });

    it.each([
        { brokenPair: [jobs[0]] }, { brokenPair: [...jobs, jobs[1]] }, { brokenPair: [jobs[0], jobs[0]] },
        { brokenPair: [jobs[0], { ...jobs[1], recipient: 'other@example.test' }] },
        { brokenPair: [jobs[0], { ...jobs[1], id: jobs[0].id }] },
        { brokenPair: [jobs[0], { ...jobs[1], lease_token: 'bad-lease' }] },
        { brokenPair: [jobs[0], { ...jobs[1], payload: { ...payload, reference: 'ENQ-23456789ABCD' } }] },
        { brokenPair: [jobs[0], { ...jobs[1], payload: { ...payload, smoke_test: false } }] },
        { brokenPair: [jobs[0], { ...jobs[1], channel: 'sms' }] },
        { brokenPair: [jobs[0], { ...jobs[1], provider_reference: 'already-accepted' }] },
    ])('will not send, record, or finalize any malformed/wrong-scope pair', async ({ brokenPair }) => {
        const rpc = mockRpc(brokenPair), transport = vi.fn();
        await expect(dispatchIntakeEmailSmoke(rpc, env, transport)).rejects.toThrow('Invalid intake email');
        expect(rpc.mock.calls.map(([name]) => name)).toEqual([smokeClaim]);
        expect(transport).not.toHaveBeenCalled();
    });

    it('never lets a smoke-tagged job reach normal send/finalization and does not wake the schedule', async () => {
        const rpc = mockRpc(jobs), transport = vi.fn();
        await expect(dispatchIntakeEmails(rpc, { ...env, INTAKE_EMAIL_ENABLED: 'true' }, transport)).rejects.toThrow('Invalid intake email claim');
        expect(rpc.mock.calls.map(([name]) => name)).toEqual(['claim_intake_email_notifications']);
        expect(await invokeIntakeWorker(env, transport)).toEqual({ enabled: false });
        expect(transport).not.toHaveBeenCalled();
    });
});

describe('actual Admin POST entry points', () => {
    function config(patch = {}) {
        for (const [key, value] of Object.entries({ ...env, ...patch })) vi.stubEnv(key, value);
        routeDb.privileged.mockReturnValue({ rpc: routeDb.rpc });
    }
    afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); });
    const req = (url = admin + '/api/intake-email-smoke', token = env.INTAKE_EMAIL_SMOKE_WORKER_SECRET) =>
        new Request(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
    it('returns 404 without any database work for disabled flags, wrong origin or wrong bearer', async () => {
        config({ INTAKE_EMAIL_SMOKE_ENABLED: 'false' });
        expect((await smokeRoute(req())).status).toBe(404);
        config();
        expect((await regularRoute(req())).status).toBe(404);
        expect((await smokeRoute(req(admin + '/api/intake-email-smoke', env.INTAKE_EMAIL_WORKER_SECRET))).status).toBe(404);
        expect((await smokeRoute(req('https://preview.example.test/api/intake-email-smoke'))).status).toBe(404);
        expect((await smokeRoute(req(admin + '/api/intake-email-smoke?reference=ENQ-FFF000AAA123'))).status).toBe(404);
        config({ INTAKE_EMAIL_ENABLED: 'true' });
        expect((await smokeRoute(req())).status).toBe(404);
        expect(routeDb.privileged).not.toHaveBeenCalled();
    });
    it('uses only pinned settings even if a POST body supplies alternate addresses', async () => {
        config();
        const fetchMock = vi.fn().mockImplementation(async () => Response.json({ id: 'fake-provider-id' }));
        vi.stubGlobal('fetch', fetchMock);
        routeDb.rpc.mockImplementation(mockRpc(jobs));
        const result = await smokeRoute(new Request(admin + '/api/intake-email-smoke', {
            method: 'POST', headers: { Authorization: 'Bearer ' + env.INTAKE_EMAIL_SMOKE_WORKER_SECRET },
            body: JSON.stringify({ reference: 'ENQ-FFF000AAA123', to: 'unapproved@example.test' }),
        }));
        expect(result.status).toBe(200);
        expect(result.headers.get('Cache-Control')).toBe('no-store');
        expect(await result.json()).toEqual({ processed: 2, accepted: 2, failed: 0, deferred: 0 });
        expect(routeDb.rpc).toHaveBeenNthCalledWith(1, smokeClaim, { smoke_reference: reference, smoke_traveller: traveller });
        expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).to)).toEqual([operations, traveller]);
    });
});
