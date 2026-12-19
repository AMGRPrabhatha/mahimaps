import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entries, faqItems, gallery, setting, type Content } from '../packages/core/src/content';

const backend = vi.hoisted(() => {
    const data: Record<string, Record<string, unknown>[]> = {};
    const configured = vi.fn(() => true);
    const db = vi.fn(async () => ({
        from: (table: string) => {
            const query = {
                select: () => query,
                eq: (field: string, value: unknown) => { items = items.filter(row => row[field] === value); return query; },
                order: async () => ({ data: items, error: failed.has(table) ? new Error('Fixture database error') : null }),
                maybeSingle: async () => ({ data: items[0] ?? null, error: null }),
            };
            let items = [...(data[table] ?? [])];
            return query;
        },
    }));
    const failed = new Set<string>();
    return { data, configured, db, failed };
});
vi.mock('server-only', () => ({}));
vi.mock('../packages/core/src/server', () => ({ configured: backend.configured, db: backend.db }));

const flags = ['MAHIMAPS_BUNDLED_PUBLIC_CONTENT', 'MAHIMAPS_LOCAL_TESTING'] as const;
const record = (kind: string, slug: string, title: string, patch: Partial<Content> = {}) => ({
    kind, slug, title, status: 'published', summary: 'An authored summary', body: [], metadata: {}, ...patch,
});

beforeEach(() => {
    for (const key of flags) vi.stubEnv(key, undefined);
    Object.keys(backend.data).forEach(key => { delete backend.data[key]; });
    backend.failed.clear();
    backend.configured.mockReturnValue(true);
    backend.db.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe('curated public content with a configured CMS', () => {
    it.each([undefined, 'false', '1', 'TRUE'])('stays CMS-only unless explicitly enabled (%s)', async value => {
        vi.stubEnv('MAHIMAPS_BUNDLED_PUBLIC_CONTENT', value);
        expect(await Promise.all([entries('tour'), entries('destination'), entries('service'), gallery('gallery-page'), faqItems()]))
            .toEqual([[], [], [], [], []]);
    });

    it('restores the exact public catalog, original Home photos, and curated Gallery replacements alongside an empty CMS', async () => {
        vi.stubEnv('MAHIMAPS_BUNDLED_PUBLIC_CONTENT', 'true');
        const [tours, destinations, services, homePhotos, galleryPhotos, questions] = await Promise.all([
            entries('tour'), entries('destination'), entries('service'), gallery(), gallery('gallery-page'), faqItems(),
        ]);
        expect([tours.length, destinations.length, services.length, homePhotos.length, galleryPhotos.length, questions.length])
            .toEqual([12, 6, 3, 28, 28, 13]);
        expect(tours.find(({ slug }) => slug === 'sigiriya-dambulla')?.image_url).toBe('/assets/images/tour-sigiriya-lion-rock.webp');
        expect(destinations.find(({ slug }) => slug === 'ella')?.image_url).toBe('/assets/images/destination-ella.webp');
        expect(homePhotos[0]).toMatchObject({ title: 'Sigiriya Rock Fortress', url: '/assets/images/sigiriya-fortress.webp' });
        expect(galleryPhotos[0]).toMatchObject({ title: 'Beach Portrait with a Snake', url: '/assets/images/gallery-beach-portrait-with-snake.webp' });
        expect(galleryPhotos.some(photo => photo.title === 'Red Mosque of Pettah')).toBe(true);
        expect(backend.db).toHaveBeenCalled();
        expect(process.env.MAHIMAPS_LOCAL_TESTING).toBeUndefined();
    });

    it('replaces matching slugs, URLs and FAQs with published records and appends new published ones', async () => {
        vi.stubEnv('MAHIMAPS_BUNDLED_PUBLIC_CONTENT', 'true');
        const originalQuestion = (await faqItems())[0].question;
        backend.data.content_entries = [
            record('tour', 'sigiriya-dambulla', 'Published Sigiriya', { image_url: '/assets/images/published.webp' }),
            record('tour', 'authored-tour', 'A published new tour'),
            { ...record('tour', 'private-tour', 'Unpublished Tour'), status: 'draft' },
            record('faq', 'revised-question', originalQuestion, { summary: 'Published answer override' }),
        ];
        backend.data.media_assets = [
            { id: 'matching', published: true, url: '/assets/images/sigiriya-fortress.webp', title: 'Published title', variants: { thumbnail: 'exact-cms-thumbnail' } },
            { id: 'new', published: true, url: '/assets/images/new-public.webp', title: 'New published photo' },
            { id: 'draft', published: false, url: '/assets/images/private.webp', title: 'Unpublished photo' },
        ];
        const tours = await entries('tour');
        expect(tours).toHaveLength(13);
        expect(tours[0]).toMatchObject({ slug: 'sigiriya-dambulla', title: 'Published Sigiriya', image_url: '/assets/images/published.webp' });
        expect(tours.at(-1)?.slug).toBe('authored-tour');
        expect(tours.some(item => item.slug === 'private-tour')).toBe(false);
        for (const presentation of ['default', 'gallery-page'] as const) {
            const photos = await gallery(presentation);
            expect(photos).toHaveLength(29);
            expect(photos[0]).toMatchObject({ id: 'matching', title: 'Published title', thumbnail_url: 'exact-cms-thumbnail' });
            expect(photos.at(-1)?.id).toBe('new');
            expect(photos.some(item => item.id === 'draft')).toBe(false);
        }
        expect((await faqItems())[0]).toEqual({ question: originalQuestion, answer: 'Published answer override' });
    });

    it('gives the bundled Home wall six ordered, distinct images without changing the dedicated Gallery', async () => {
        vi.stubEnv('MAHIMAPS_BUNDLED_PUBLIC_CONTENT', 'true');
        const photos = (await gallery('home-postcards')).slice(0, 6);
        expect(photos.map(photo => photo.title)).toEqual([
            'Sigiriya Rock Fortress', 'Mirissa Beach', 'Ella Hills', 'Galle Fort', 'Nine Arch Bridge', 'Temple of the Tooth',
        ]);
        expect(new Set(photos.map(photo => photo.url)).size).toBe(6);
        expect(photos[2]).toMatchObject({
            url: '/assets/images/destination-ella.webp',
            alt: 'Illustration of Ella Gap seen from a tea-covered hillside',
        });
        expect(photos[4].url).toBe('/assets/images/ella-nine-arch.webp');
        expect((await gallery('gallery-page'))[2].title).toBe('Pilkington Point (Haputale)');
        expect((await gallery())[2].url).toBe('/assets/images/ella-nine-arch.webp');
    });

    it('retains a published Ella photo even when its source URL matches the legacy pair', async () => {
        vi.stubEnv('MAHIMAPS_BUNDLED_PUBLIC_CONTENT', 'true');
        backend.data.media_assets = [
            { id: 'ella-cms', url: '/assets/images/ella-nine-arch.webp', title: 'Ella Hills', alt: 'CMS authored alt', published: true },
            { id: 'draft-ella', url: '/assets/images/destination-ella.webp', title: 'Draft', published: false },
        ];
        const photos = await gallery('home-postcards');
        expect(photos[2]).toMatchObject({
            id: 'ella-cms', url: '/assets/images/ella-nine-arch.webp', title: 'Ella Hills', alt: 'CMS authored alt',
        });
        expect(photos.some(photo => photo.id === 'draft-ella')).toBe(false);
    });

    it.each([0, 1, 2, 3, 4, 5])('uses the exact ordered CMS pictures when only %s are published and bundled content is off', async count => {
        backend.data.media_assets = [
            { id: 'hidden', url: '/draft.webp', title: 'Draft', published: false },
            ...Array.from({ length: count }, (_, i) => ({
                id: `published-${i}`, url: `/gallery-${i}.webp`, title: `Photo ${i}`, alt: `Photo ${i} alt`, published: true,
            })),
        ];
        expect((await gallery('home-postcards')).map(photo => photo.id)).toEqual(
            Array.from({ length: count }, (_, i) => `published-${i}`),
        );
    });

    it('does not fabricate policy, journal, testimonial or settings content, and does not hide errors', async () => {
        vi.stubEnv('MAHIMAPS_BUNDLED_PUBLIC_CONTENT', 'true');
        backend.data.content_entries = [
            record('page', 'privacy-policy', 'Approved Privacy Policy'),
            { ...record('page', 'terms-and-conditions', 'Draft terms'), status: 'draft' },
        ];
        expect((await entries('page')).map(item => item.slug)).toEqual(['privacy-policy']);
        expect(await entries('blog')).toEqual([]);
        expect(await entries('testimonial')).toEqual([]);
        expect(await setting('contact', { email: 'fallback@example.test' })).toEqual({ email: 'fallback@example.test' });
        backend.failed.add('media_assets');
        await expect(gallery()).rejects.toThrow('Gallery could not be loaded');
        backend.failed.add('content_entries');
        await expect(entries('tour')).rejects.toThrow('Published content could not be loaded');
    });

    it('preserves both unconfigured and explicitly local-preview behaviour', async () => {
        backend.configured.mockReturnValue(false);
        expect((await entries('tour')).length).toBe(12);
        expect(backend.db).not.toHaveBeenCalled();
        backend.configured.mockReturnValue(true);
        vi.stubEnv('MAHIMAPS_LOCAL_TESTING', '1');
        expect((await entries('tour')).length).toBe(12);
        expect((await gallery('gallery-page'))[0].title).toBe('Beach Portrait with a Snake');
    });
});
