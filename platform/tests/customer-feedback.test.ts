import { describe, expect, it } from 'vitest';
import { Readable } from 'node:stream';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createPreviewStore } from '../dev/admin-preview/store.mjs';
import { createLocalService } from '../dev/local-testing/service.mjs';
import { modules } from '../packages/core/src/modules';
import * as validation from '../packages/core/src/validation';
import { customerFeedbackSchema, guestFeedbackName, profileCanLeaveFeedback, publicFeedbackPageSchema } from '../packages/core/src/feedback';

const sample = { comment: 'The journey information helped our party plan a fictional trip.', rating: 4, consent: true };

describe('feedback form and projections', () => {
    it('uses only the selected alias or generic public label', () => {
        expect(customerFeedbackSchema.parse({ ...sample, public_name: '' }).public_name).toBe(guestFeedbackName);
        for (const name of ['Rasith', 'රසිත්', 'தமிழ்']) expect(customerFeedbackSchema.parse({ ...sample, public_name: name }).public_name).toBe(name);
    });
    it('requires real consent and blocks obvious contact details', () => {
        for (const invalid of [{ consent: false }, { rating: 0 }, { rating: 3.5 }, { public_name: 'alias@example.test' },
            { public_name: 'Member 123' }, { comment: 'Contact me on example@example.test' }, { comment: 'My private number is +12025550123' }, { comment: 'Read https://example.test for bookings' }]) {
            expect(customerFeedbackSchema.safeParse({ ...sample, ...invalid }).success).toBe(false);
        }
    });
    it('requires a complete profile and stops during account deletion review', () => {
        const profile = { full_name: 'Sample Traveller', email: 'sample@example.test' };
        expect(profileCanLeaveFeedback(profile)).toBe(true);
        expect(profileCanLeaveFeedback({ ...profile, full_name: ' ' })).toBe(false);
        expect(profileCanLeaveFeedback({ ...profile, email: null })).toBe(false);
        expect(profileCanLeaveFeedback({ ...profile, deletion_requested_at: '2026-12-01' })).toBe(false);
    });
    it('strips non-public attributes from the About DTO as a second safeguard', () => {
        const result = publicFeedbackPageSchema.parse({ count: 1, rows: [{
            id: '00000000-0000-4000-8000-000000000001', public_name: 'Guest', comment: sample.comment, rating: 4,
            customer_id: 'private', status: 'approved', reviewed_at: 'private', email: 'sample@example.test',
        }] });
        expect(Object.keys(result.rows[0]).sort()).toEqual(['comment', 'id', 'public_name', 'rating']);
    });
});

describe('shared local feedback service', () => {
    it('limits own feedback, persists decisions, and withdraws when account deletion is requested', async () => {
        const dir = mkdtempSync(path.join(tmpdir(), 'mahimaps-feedback-unit-'));
        const reopen = () => createLocalService({ store: createPreviewStore(modules), validation, secret: 'a'.repeat(64), storageDir: dir });
        const service = reopen();
        async function invoke(method: string, url: string, data: unknown = {}, cookie = '') {
            const request = Object.assign(Readable.from([Buffer.from(JSON.stringify(data))]), {
                method, url, headers: { host: 'localhost:3000', origin: 'http://localhost:3000', cookie },
            });
            const headers: Record<string, string> = {};
            let written = '';
            const response = { statusCode: 0, setHeader: (key: string, value: string) => { headers[key] = value; }, end: (value: string) => { written = value; } };
            await service.handle(request, response);
            return { status: response.statusCode, body: JSON.parse(written), headers };
        }
        async function login(letter: 'a' | 'b') {
            const challenge = await invoke('POST', '/api/local-auth/challenge', { contact: 'customer-' + letter + '@example.test', mode: 'login' });
            expect(challenge.status).toBe(200);
            const verified = await invoke('POST', '/api/local-auth/verify', {
                challenge_id: challenge.body.challenge_id, code: challenge.body.development_code,
            });
            expect(verified.status).toBe(200);
            return verified.headers['Set-Cookie'].split(';')[0];
        }
        const publicPage = () => service.query({ operation: 'rpc', name: 'published_customer_feedback' }, '').data;
        const own = (cookie: string) => service.query({ operation: 'rpc', name: 'customer_feedback_snapshot' }, cookie).data;
        const moderate = (id: string, revision: number, decision: string) => service.manage({ action: 'moderate_feedback', id, data: { revision, decision } });
        try {
            const a = await login('a'), b = await login('b');
            expect(publicPage()).toEqual({ rows: [], count: 0 });
            expect((await invoke('POST', '/api/account/feedback', sample, a)).status).toBe(201);
            expect((await invoke('POST', '/api/account/feedback', sample, a)).status).toBe(409);
            expect(own(a).feedback.status).toBe('pending');
            expect(own(b).feedback).toBeNull();
            expect(publicPage()).toEqual({ rows: [], count: 0 });
            const pending = service.adminFeedback('pending', 1).rows[0];
            moderate(pending.id, pending.revision, 'approve');
            expect(publicPage()).toEqual({
                rows: [{ id: pending.id, public_name: guestFeedbackName, comment: sample.comment, rating: 4 }], count: 1,
            });
            const exported = await invoke('GET', '/api/account/export', {}, a);
            expect(exported.body.feedback).toMatchObject({ status: 'approved', comment: sample.comment });
            expect(exported.body.feedback).not.toHaveProperty('customer_id');
            moderate(pending.id, pending.revision, 'unpublish');
            expect(publicPage()).toEqual({ rows: [], count: 0 });
            expect((await invoke('POST', '/api/account/feedback', sample, a)).status).toBe(201);
            const resubmitted = service.adminFeedback('pending', 1).rows[0];
            expect(resubmitted.revision).toBe(2);
            moderate(resubmitted.id, resubmitted.revision, 'reject');
            expect(own(a).feedback.status).toBe('rejected');
            expect(publicPage()).toEqual({ rows: [], count: 0 });

            expect((await invoke('POST', '/api/account/feedback', sample, a)).status).toBe(201);
            const rereview = service.adminFeedback('pending', 1).rows[0];
            moderate(rereview.id, rereview.revision, 'approve');
            expect((await invoke('DELETE', '/api/account/feedback', { revision: rereview.revision }, a)).status).toBe(200);
            expect(own(a).feedback.status).toBe('withdrawn');
            expect(publicPage()).toEqual({ rows: [], count: 0 });

            expect((await invoke('POST', '/api/account/feedback', { ...sample, public_name: 'Other traveller' }, b)).status).toBe(201);
            const other = service.adminFeedback('pending', 1).rows[0];
            moderate(other.id, other.revision, 'approve');
            expect(publicPage().count).toBe(1);
            expect((await invoke('DELETE', '/api/account', {}, b)).status).toBe(200);
            expect(own(b)).toMatchObject({ ready: false, deletion_pending: true, feedback: { status: 'withdrawn' } });
            expect(publicPage()).toEqual({ rows: [], count: 0 });
            expect(reopen().adminFeedback('withdrawn', 1).count).toBe(2);
        } finally { rmSync(dir, { recursive: true, force: true }); }
    });
});
