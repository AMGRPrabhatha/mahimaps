import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Home keeps its original inspiration and booking form and presents one colorful travel feature', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#home-arrival-title')).toBeVisible();
    await expect(page.getByPlaceholder('Pickup town')).toBeVisible();
    const inspiration = page.locator('#shared-taxi-intro');
    await expect(inspiration.getByRole('heading', { name: 'Shared Taxi. Your island, connected.' })).toBeVisible();
    for (const title of ['Shared Taxi', 'Private & airport transfers', 'Personalized island tours']) {
        await expect(inspiration.getByRole('heading', { name: title, exact: true })).toHaveCount(1);
    }
    const feature = page.locator('#why-travel-with-us');
    await expect(feature.getByRole('heading', { name: 'A local touch makes all the difference.', level: 2 })).toBeVisible();
    await expect(feature.getByRole('listitem')).toHaveCount(3);
    await expect(feature.locator('img')).toHaveCount(0);
    await expect(page.locator('main .service-grid')).toHaveCount(0);
    await expect(page.locator('main .why-heading')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Together for the journey. Individual by design.' })).toBeVisible();
    const link = feature.getByRole('link', { name: 'How we arrange it' });
    await expect(feature.getByRole('link')).toHaveCount(1);
    await expect(link).toHaveAttribute('href', '/how-it-works');
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/how-it-works$/);
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('#why-travel-with-us')).toHaveCount(0);
});

test('Editorial board, list and CTA fit compact and wide viewports', async ({ page }) => {
    await page.goto('/#why-travel-with-us');
    const feature = page.locator('#why-travel-with-us');
    for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await feature.evaluate(section => {
            const bounds = section.getBoundingClientRect();
            const content = [...section.querySelectorAll('h2,li,a')];
            return content.every(el => {
                const rect = el.getBoundingClientRect();
                return rect.left >= bounds.left && rect.right <= bounds.right + 1 && rect.width > 0;
            }) && document.documentElement.scrollWidth <= innerWidth + 1;
        }), String(width)).toBe(true);
        const link = feature.getByRole('link', { name: 'How we arrange it' });
        expect((await link.boundingBox())?.height, String(width)).toBeGreaterThanOrEqual(44);
    }
});
