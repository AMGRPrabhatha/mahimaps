import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('phone card sections show a next card and stay in the viewport', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const groups = [
        ['/', 'Ways to travel with MahiMaps'],
        ['/tours', 'Tour cards'],
        ['/destinations', 'Destination cards'],
        ['/vehicles', 'Vehicle categories'],
        ['/gallery', 'Gallery photographs'],
        ['/shared-taxi', 'Shared journey ideas'],
        ['/how-it-works', 'How your booking works'],
    ];
    for (const [path, name] of groups) {
        await page.goto(path);
        const rail = page.getByRole('region', { name, exact: true });
        await expect(rail, path).toBeVisible();
        expect(await rail.evaluate(el => {
            const head = el.children[0].getBoundingClientRect();
            const next = el.children[1].getBoundingClientRect();
            const end = el.getBoundingClientRect().right;
            return head.right < next.left && next.left < end && next.right > end;
        }), path).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    }
});

test('phone rails are reachable by keyboard and preserve the destination links', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/destinations');
    const rail = page.getByRole('region', { name: 'Destination cards', exact: true });
    await rail.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => rail.evaluate(el => el.scrollLeft)).toBeGreaterThan(25);
    await page.keyboard.press('End');
    const last = rail.locator(':scope > a').last();
    await expect.poll(() => last.evaluate(el => {
        const view = el.parentElement!.getBoundingClientRect();
        const card = el.getBoundingClientRect();
        return card.left >= view.left - 2 && card.right <= view.right + 2;
    })).toBe(true);
    const href = await last.getAttribute('href');
    await last.click();
    await expect(page).toHaveURL(new RegExp(href + '$'));
    await expect(page.locator('main h1')).toBeVisible();
});

test('desktop vehicles still fit on one four-card row and the phone CTA is intact', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/vehicles');
    const rail = page.locator('[data-mobile-rail=vehicles]');
    const cards = rail.locator(':scope > article');
    await expect(cards).toHaveCount(4);
    expect(await cards.evaluateAll(nodes => new Set(nodes.map(el => Math.round(el.getBoundingClientRect().top))).size)).toBe(1);
    expect(await rail.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.setViewportSize({ width: 430, height: 850 });
    await expect(page.getByRole('region', { name: 'Vehicle categories', exact: true })).toBeVisible();
    const filters = page.locator('[aria-label="Filter vehicle categories"]');
    await filters.getByRole('button', { name: 'Compact', exact: true }).click();
    await expect(cards).toHaveCount(1);
    await cards.first().getByRole('link', { name: /^Request transfer for / }).click();
    await expect(page).toHaveURL(/\/vehicles#booking$/);
    await expect(page.locator('#booking #request')).toBeVisible();
});

test('mobile navigation closes on Escape while focus is on its opener', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    const opener = page.getByRole('button', { name: 'Open navigation', exact: true });
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('navigation', { name: 'Mobile navigation', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('navigation', { name: 'Mobile navigation', exact: true })).toHaveCount(0);
    await expect(opener).toBeFocused();
});
