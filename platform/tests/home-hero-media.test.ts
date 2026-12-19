import { describe, expect, it } from 'vitest';
import { defaultHomeHeroPoster, resolveHomeHeroPoster } from '../apps/customer/components/home-hero-media';

describe('Home hero poster', () => {
    it('uses the new shoreline still for a missing, blank, or older bundled default', () => {
        for (const image of [undefined, null, ' ', '/assets/images/surfing-sunset.jpg', defaultHomeHeroPoster]) {
            expect(resolveHomeHeroPoster(image)).toBe(defaultHomeHeroPoster);
        }
    });

    it('keeps other configured images from the content manager', () => {
        expect(resolveHomeHeroPoster('/assets/images/own-home-photo.webp')).toBe('/assets/images/own-home-photo.webp');
        expect(resolveHomeHeroPoster('https://example.test/media/home.jpg?width=1920')).toBe('https://example.test/media/home.jpg?width=1920');
    });
});
