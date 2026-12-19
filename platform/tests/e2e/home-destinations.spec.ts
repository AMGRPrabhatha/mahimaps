import { expect, test } from '@playwright/test';

const links = [
    ['Sigiriya', '/destinations/sigiriya'], ['Ella', '/destinations/ella'],
    ['Mirissa', '/destinations/mirissa'], ['Galle', '/destinations/galle'],
    ['Kandy', '/destinations/kandy'], ['Yala', '/destinations/yala'],
] as const;

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Home destination index keeps all six links, follows detail links and leaves the rest of Home intact', async ({ page }) => {
    await page.goto('/');
    const area = page.getByRole('region', { name: 'Find your kind of Sri Lanka.' });
    await expect(area).toBeVisible();
    await expect(area.getByRole('link', { name: 'All destinations' })).toHaveAttribute('href', '/destinations');
    await expect(area.getByRole('listitem')).toHaveCount(5);
    await expect(area.locator('[data-mobile-rail]')).toHaveCount(0);
    expect(await area.locator('a[href^="/destinations/"]').evaluateAll(nodes => nodes.map(node => node.getAttribute('href'))))
        .toEqual(links.map(([, path]) => path));
    for (const [name, path] of links) {
        const destination = area.getByRole('link', { name: 'Explore ' + name, exact: true });
        await expect(destination).toHaveAttribute('href', path);
        await expect(destination.locator('img')).toHaveCount(1);
    }
    const lead = area.getByRole('link', { name: 'Explore Sigiriya', exact: true });
    await lead.scrollIntoViewIfNeeded();
    await lead.locator('img').evaluate(async (img: HTMLImageElement) => { await img.decode(); });
    await expect(page.locator('#shared-taxi-intro')).toBeVisible();
    await expect(page.locator('#why-travel-with-us')).toBeVisible();
    await expect(page.locator('.quick-request')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Together for the journey. Individual by design.' })).toBeVisible();
    await lead.click();
    await expect(page).toHaveURL(/\/destinations\/sigiriya$/);
    await expect(page.locator('main h1')).toHaveText('Sigiriya');
    await page.goto('/#home-destinations');
    const last = area.getByRole('link', { name: 'Explore Yala', exact: true });
    await last.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/destinations\/yala$/);
    await expect(page.locator('main h1')).toHaveText('Yala');
});

test('Home destination index is static and fully fits mobile and desktop sizes', async ({ page }) => {
    await page.goto('/#home-destinations');
    const area = page.locator('#home-destinations');
    const lead = area.getByRole('link', { name: 'Explore Sigiriya', exact: true });
    const remainder = area.getByRole('list', { name: 'More Sri Lanka destinations' });
    for (const width of [320, 390, 760, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const feature = (await lead.boundingBox())!;
        const index = (await remainder.boundingBox())!;
        if (width <= 760) {
            expect(index.y, String(width)).toBeGreaterThan(feature.y + feature.height);
        } else {
            expect(index.x, String(width)).toBeGreaterThan(feature.x + feature.width);
        }
        expect(await area.evaluate(section => {
            const bounds = section.getBoundingClientRect();
            return [...section.querySelectorAll('a')].every(link => {
                const rect = link.getBoundingClientRect();
                return rect.left >= bounds.left && rect.right <= bounds.right + 1 && rect.height >= 44;
            }) && document.documentElement.scrollWidth <= innerWidth + 1;
        }), String(width)).toBe(true);
    }
});
