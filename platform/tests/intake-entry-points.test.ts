import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as storeRide } from '../apps/customer/app/api/requests/route';
import { POST as storeContact } from '../apps/customer/app/api/enquiries/route';
import { POST as dispatch } from '../apps/admin/app/api/intake-email-worker/route';
import { colomboDate } from '../packages/core/src/validation';

const db = vi.hoisted(() => ({ rpc: vi.fn(), privilegedRpc: vi.fn(), guard: vi.fn() }));
vi.mock('@mahimaps/core/server.ts', () => ({
    rpc: db.rpc, privileged: () => ({ rpc: db.privilegedRpc }),
    sameOrigin: db.guard, captcha: vi.fn(), rateLimit: vi.fn(),
    failure: () => Response.json({ error: 'Synthetic store failure' }, { status: 409 }),
}));
function post(path: string, data: Record<string, unknown>) {
    return new Request('https://customer.example.test' + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://customer.example.test' },
        body: JSON.stringify(data),
    });
}
const key = '8fc926d9-6281-4e31-af78-e8d38ccf3fa1';

beforeEach(() => {
    db.guard.mockReset().mockResolvedValue(undefined);
    db.rpc.mockReset();
    db.privilegedRpc.mockReset();
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('real form route handlers use the transactional store, not the email transport', () => {
    const ride = {
        pickup_town: 'Galle', pickup_address: 'Fictional station', destination_town: 'Kandy',
        dropoff_address: 'Fictional hotel', travel_date: colomboDate(new Date(Date.now() + 3 * 86400000)),
        pickup_time: '10:00', flexible: false, adults: 1, children: 0, small_luggage: 1, large_luggage: 0,
        child_seats: 0, shared_consent: true, terms: true, terms_version: '2026-12-v1', idempotency_key: key,
    };
    it.each(['shared', 'private'])('saves a %s request and reports reference only on success', async kind => {
        const outbound = vi.fn(); vi.stubGlobal('fetch', outbound);
        db.rpc.mockResolvedValue({ id: 'synthetic-request', reference: 'REQ-123456789ABC' });
        const response = await storeRide(post('/api/requests', { ...ride, kind }));
        expect(response.status).toBe(201);
        expect(await response.json()).toEqual({ request: { id: 'synthetic-request', reference: 'REQ-123456789ABC' } });
        expect(db.rpc).toHaveBeenCalledWith('create_ride_request', { idem: key, p: expect.objectContaining({ kind }) });
        db.rpc.mockRejectedValue(new Error('Rejected fixture'));
        expect((await storeRide(post('/api/requests', { ...ride, kind }))).status).toBe(409);
        expect(outbound).not.toHaveBeenCalled();
    });

    it('preserves Contact retry identity and reports a failed store without any mail calls', async () => {
        const outbound = vi.fn(); vi.stubGlobal('fetch', outbound);
        const enquiry = { name: 'Fictional Guest', email: 'guest@example.test', phone: '', subject: 'Fictional subject',
            category: 'general', message: 'Fictional enquiry', captcha: 'synthetic-captcha', idempotency_key: key };
        db.privilegedRpc.mockResolvedValue({ data: 'ENQ-123456789ABC', error: null });
        const response = await storeContact(post('/api/enquiries', enquiry));
        expect(response.status).toBe(201);
        expect(await response.json()).toEqual({ reference: 'ENQ-123456789ABC' });
        expect(db.privilegedRpc).toHaveBeenCalledWith('submit_enquiry', { p: expect.objectContaining({ idempotency_key: key }) });
        db.privilegedRpc.mockResolvedValue({ error: new Error('Rejected fixture') });
        expect((await storeContact(post('/api/enquiries', enquiry))).status).toBe(409);
        expect(outbound).not.toHaveBeenCalled();
    });

    it('an unenabled worker route never calls the database', async () => {
        vi.stubEnv('INTAKE_EMAIL_ENABLED', 'false');
        const response = await dispatch(new Request('https://admin.example.test/api/intake-email-worker', { method: 'POST' }));
        expect(response.status).toBe(404);
        expect(db.privilegedRpc).not.toHaveBeenCalled();
    });
});
