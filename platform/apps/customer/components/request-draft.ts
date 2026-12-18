import type { RideInput } from '@mahimaps/core/validation.ts';

type Surface = 'shared' | 'private';
type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Draft = { values: RideInput; idempotency_key: string; savedAt: number };
type Drafts = Partial<Record<Surface, Draft>>;

// Keep one storage entry so signing out still clears both request forms.
const key = 'mahimaps:request';
const lifetime = 2 * 60 * 60 * 1000;
const kinds = ['shared', 'private', 'return', 'airport', 'hotel', 'intercity', 'custom'];

function isDraft(value: unknown, now: number): value is Draft {
    if (!value || typeof value !== 'object') return false;
    const draft = value as Partial<Draft>;
    return typeof draft.savedAt === 'number' && now - draft.savedAt < lifetime
        && typeof draft.idempotency_key === 'string' && !!draft.values
        && kinds.includes(draft.values.kind);
}

function draftsIn(storage: StoragePort, now: number): Drafts {
    const raw = storage.getItem(key);
    if (!raw) return {};
    try {
        const stored = JSON.parse(raw);
        // Preserve a usable draft from before the two forms had separate slots.
        if (isDraft(stored, now)) return { [stored.values.kind === 'shared' ? 'shared' : 'private']: stored };
        if (!stored || typeof stored !== 'object') return {};
        return {
            ...(isDraft(stored.shared, now) ? { shared: stored.shared } : {}),
            ...(isDraft(stored.private, now) ? { private: stored.private } : {}),
        };
    } catch {
        return {};
    }
}

export function readRequestDraft(storage: StoragePort, surface: Surface, now = Date.now()) {
    return draftsIn(storage, now)[surface];
}

export function saveRequestDraft(storage: StoragePort, surface: Surface, values: RideInput, fresh = false) {
    const now = Date.now();
    const drafts = draftsIn(storage, now);
    const draft = {
        values,
        idempotency_key: (!fresh && drafts[surface]?.idempotency_key) || crypto.randomUUID(),
        savedAt: now,
    };
    storage.setItem(key, JSON.stringify({ ...drafts, [surface]: draft }));
    return draft;
}

export function clearRequestDraft(storage: StoragePort, surface: Surface) {
    const drafts = draftsIn(storage, Date.now());
    delete drafts[surface];
    if (Object.keys(drafts).length) storage.setItem(key, JSON.stringify(drafts));
    else storage.removeItem(key);
}
