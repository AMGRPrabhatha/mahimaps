import { describe, expect, it } from 'vitest';
import type { RideInput } from '../packages/core/src/validation';
import { clearRequestDraft, readRequestDraft, saveRequestDraft } from '../apps/customer/components/request-draft';

function storage() {
    const values = new Map<string, string>();
    return {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
        removeItem: (key: string) => { values.delete(key); },
    };
}

const ride = (kind: RideInput['kind'], pickup_town: string): RideInput => ({
    kind, pickup_town, pickup_address: 'Fictional hotel', destination_town: 'Udawalawe',
    dropoff_address: 'Fictional lodge', travel_date: '2030-12-31', pickup_time: '08:00',
    flexible: false, adults: 1, children: 0, small_luggage: 0, large_luggage: 0,
    child_seats: 0, shared_consent: kind === 'shared', terms: true, terms_version: '2026-12-v1',
});

describe('ride drafts keep each customer form independent', () => {
    it('does not display a Shared Taxi draft in Private Transfers', () => {
        const tab = storage();
        saveRequestDraft(tab, 'shared', ride('shared', 'Galle'));
        expect(readRequestDraft(tab, 'private')).toBeUndefined();
        saveRequestDraft(tab, 'private', ride('airport', 'Bandaranaike Airport'));
        expect(readRequestDraft(tab, 'shared')?.values.pickup_town).toBe('Galle');
        expect(readRequestDraft(tab, 'private')?.values.kind).toBe('airport');
        clearRequestDraft(tab, 'private');
        expect(readRequestDraft(tab, 'private')).toBeUndefined();
        expect(readRequestDraft(tab, 'shared')?.values.pickup_town).toBe('Galle');
    });

    it('reuses a key for the same form and gives a fresh quick request a new key', () => {
        const tab = storage();
        const initial = saveRequestDraft(tab, 'shared', ride('shared', 'Galle'));
        expect(saveRequestDraft(tab, 'shared', ride('shared', 'Galle')).idempotency_key).toBe(initial.idempotency_key);
        expect(saveRequestDraft(tab, 'shared', ride('shared', 'Matara'), true).idempotency_key).not.toBe(initial.idempotency_key);
        clearRequestDraft(tab, 'shared');
        expect(tab.getItem('mahimaps:request')).toBeNull();
    });

    it('restores a legacy draft only on the matching form, until it expires', () => {
        const tab = storage(), now = Date.now();
        tab.setItem('mahimaps:request', JSON.stringify({ values: ride('private', 'Galle'), idempotency_key: 'older', savedAt: now }));
        expect(readRequestDraft(tab, 'shared', now)).toBeUndefined();
        expect(readRequestDraft(tab, 'private', now)?.idempotency_key).toBe('older');
        expect(readRequestDraft(tab, 'private', now + 2 * 60 * 60 * 1000)).toBeUndefined();
    });
});
