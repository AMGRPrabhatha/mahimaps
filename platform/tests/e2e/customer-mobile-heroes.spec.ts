import { expect, test } from '@playwright/test';

const illustrated = [
    ['/', '.home-arrival-scene', true],
    ['/shared-taxi', '.service-banner', false],
    ['/private-transfers', '.service-hero-image', false],
    ...['tours', 'destinations', 'about', 'vehicles', 'gallery', 'contact', 'faq', 'blog', 'how-it-works']
        .map(name => ['/' + name, '.explore-hero-photo', false] as const),
    ['/tours/sigiriya-dambulla', '[data-phone-hero="tour"] > header > div:has(> img)', false],
    ['/destinations/galle', '[data-phone-hero="destination"] > header > div:has(> img)', false],
] as const;

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
});

test('the two independent phone controls overlap real lead photos without covering copy', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'The representative route matrix uses phone touch emulation.');
    test.setTimeout(45000);
    const header = page.getByRole('banner');
    for (const [path, selector, home] of illustrated) {
        expect((await page.goto(path))?.status(), path).toBe(200);
        const photo = page.locator(selector);
        await expect(photo, path).toBeVisible();
        const frame = (await photo.boundingBox())!;
        const logo = (await header.getByRole('link', { name: 'MahiMaps home' }).boundingBox())!;
        const menu = (await header.getByRole('button', { name: 'Open navigation' }).boundingBox())!;
        const title = (await page.getByRole('heading', { level: 1 }).first().boundingBox())!;

        for (const control of [logo, menu]) {
            expect(control.y - frame.y, path).toBeGreaterThanOrEqual(2);
            expect(control.y - frame.y, path).toBeLessThanOrEqual(7);
            expect(control.x, path).toBeGreaterThan(frame.x);
            expect(control.x + control.width, path).toBeLessThan(frame.x + frame.width);
            expect(control.height, path).toBeGreaterThanOrEqual(44);
        }
        expect(title.y, path).toBeGreaterThan(Math.max(logo.y + logo.height, menu.y + menu.height));
        if (!home && path !== '/shared-taxi') {
            expect(title.y, path).toBeGreaterThan(frame.y + frame.height);
        }
        const row = await header.locator('.nav-row').evaluate(el => {
            const style = getComputedStyle(el);
            return [style.backgroundColor, style.backgroundImage, style.backdropFilter, style.pointerEvents];
        });
        expect(row, path).toEqual(['rgba(0, 0, 0, 0)', 'none', 'none', 'none']);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    }
});

test('text-first pages use the same safe phone controls without covering headings or fields', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'The representative route matrix uses phone touch emulation.');
    const header = page.getByRole('banner');
    for (const path of ['/login', '/account', '/privacy-policy', '/terms-and-conditions', '/driver-community']) {
        expect((await page.goto(path))?.status(), path).toBe(200);
        await expect(page.locator('main > [data-phone-hero]'), path).toHaveCount(0);
        expect(await header.evaluate(el => getComputedStyle(el).marginBottom), path).toBe('17px');
        const bar = (await header.boundingBox())!;
        const title = (await page.getByRole('heading', { level: 1 }).first().boundingBox())!;
        expect(title.y, path).toBeGreaterThan(bar.y + bar.height);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    }
    await page.goto('/login');
    const email = page.locator('main input[type=email]');
    await expect(email).toBeVisible();
    await email.focus();
    await expect(email).toBeFocused();
});
