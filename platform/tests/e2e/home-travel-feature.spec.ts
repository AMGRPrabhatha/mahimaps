import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Home keeps the original inspiration and booking form alongside the two travel features', async ({ page }) => {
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
    await expect(feature.getByRole('heading', { level: 3 })).toHaveCount(2);
    await expect(feature.locator('img')).toHaveCount(0);
    await expect(page.locator('main .service-grid')).toHaveCount(0);
    await expect(page.locator('main .why-heading')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Together for the journey. Individual by design.' })).toBeVisible();
    const plan = feature.getByRole('link', { name: 'How we arrange it' });
    const shared = feature.getByRole('link', { name: 'Explore Shared Taxi' });
    await expect(feature.getByRole('link')).toHaveCount(2);
    await expect(plan).toHaveAttribute('href', '/how-it-works');
    await expect(shared).toHaveAttribute('href', '/shared-taxi');
    await plan.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/how-it-works$/);
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('#why-travel-with-us')).toHaveCount(0);
    await page.goto('/#why-travel-with-us');
    await shared.click();
    await expect(page).toHaveURL(/\/shared-taxi$/);
});

test('Why travel is two sibling color blocks with a freestanding heading and mobile stacking', async ({ page }) => {
    await page.goto('/#why-travel-with-us');
    const feature = page.locator('#why-travel-with-us');
    const planning = feature.getByRole('link', { name: 'How we arrange it' });
    const shared = feature.getByRole('link', { name: 'Explore Shared Taxi' });
    const heading = feature.getByRole('heading', { level: 2 });
    expect(await planning.evaluate(node => getComputedStyle(node).backgroundImage)).toContain('rgb(213, 228, 250)');
    expect(await shared.evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgb(231, 255, 46)');
    expect(await planning.evaluate(node => {
        const parent = getComputedStyle(node.parentElement!);
        return [parent.backgroundColor, parent.backgroundImage];
    })).toEqual(['rgba(0, 0, 0, 0)', 'none']);
    for (const width of [320, 390, 760, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const left = (await planning.boundingBox())!, right = (await shared.boundingBox())!;
        const top = (await heading.boundingBox())!;
        expect(top.y + top.height, String(width)).toBeLessThan(left.y);
        if (width <= 760) {
            expect(right.y, String(width)).toBeGreaterThan(left.y + left.height);
            expect(left.width, String(width)).toBeCloseTo(right.width, 0);
        } else {
            expect(right.x, String(width)).toBeGreaterThan(left.x + left.width);
            expect(left.y, String(width)).toBeCloseTo(right.y, 0);
            expect(left.width / (left.width + right.width), String(width)).toBeCloseTo(.655, 2);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), String(width)).toBe(true);
    }
});
