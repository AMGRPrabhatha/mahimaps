import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Shared Taxi welcome waits approximately five seconds, focuses close, and stays dismissed', async ({ page }) => {
    await page.goto('/');
    const popup = page.getByRole('dialog', { name: 'Share the ride. See more of Sri Lanka.' });
    await expect(popup).not.toBeVisible();
    await page.clock.fastForward(3_800);
    await expect(popup).not.toBeVisible();
    await page.clock.fastForward(1_500);
    await expect(popup).toBeVisible();
    await expect(popup.getByRole('button', { name: 'Close Shared Taxi introduction' })).toBeFocused();
    expect(await popup.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await popup.locator('img').evaluate(async (img: HTMLImageElement) => { await img.decode(); });
    await page.keyboard.press('Escape');
    await expect(popup).not.toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
    await page.reload();
    await page.clock.fastForward(5_500);
    await expect(popup).not.toBeVisible();
});

test('welcome request CTA opens the existing form and does not reopen over the request', async ({ page }) => {
    await page.goto('/');
    const popup = page.getByRole('dialog');
    await expect(popup).not.toBeVisible();
    await page.clock.fastForward(5_500);
    await expect(popup).toBeVisible();
    await popup.getByRole('link', { name: 'Request a Shared Taxi' }).click();
    await expect(page).toHaveURL(/\/shared-taxi#request$/);
    await expect(page.getByLabel('Pickup town or city', { exact: true })).toBeVisible();
    await page.clock.fastForward(5_500);
    await expect(popup).not.toBeVisible();
});

test('welcome does not interrupt a draft or survive leaving a public page for sign-in', async ({ page }) => {
    await page.goto('/');
    const pickup = page.getByPlaceholder('Pickup town');
    await pickup.fill('Synthetic pickup');
    await pickup.blur();
    await page.clock.fastForward(6_000);
    await expect(page.locator('.shared-welcome')).not.toBeVisible();
    await expect(pickup).toHaveValue('Synthetic pickup');
    await page.goto('/gallery');
    await page.clock.fastForward(3_000);
    await page.getByRole('contentinfo').getByRole('link', { name: 'My Account', exact: true }).click();
    await expect(page).toHaveURL(/\/login$|\/login\?|\/account$/);
    await page.clock.fastForward(6_000);
    await expect(page.locator('.shared-welcome')).not.toBeVisible();
    await page.goto('/shared-taxi#request');
    await page.clock.fastForward(6_000);
    await expect(page.locator('.shared-welcome')).not.toBeVisible();
});

test('welcome close keeps a generous target around a small icon and keyboard focus ring', async ({ page }) => {
    await page.goto('/');
    await page.clock.fastForward(5_500);
    const popup = page.getByRole('dialog');
    const close = popup.getByRole('button', { name: 'Close Shared Taxi introduction' });
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(popup.getByRole('link', { name: 'Request a Shared Taxi' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    const metrics = await close.evaluate(button => {
        const bounds = button.getBoundingClientRect();
        const visual = button.firstElementChild!;
        const icon = visual.querySelector('svg')!;
        const circle = visual.getBoundingClientRect();
        const glyph = icon.getBoundingClientRect();
        const style = getComputedStyle(visual);
        const x = bounds.left + 2;
        const y = bounds.top + bounds.height / 2;
        return {
            hit: [bounds.width, bounds.height],
            circle: [circle.width, circle.height],
            glyph: [glyph.width, glyph.height],
            ring: [style.outlineStyle, style.outlineWidth, style.outlineOffset],
            outerRing: getComputedStyle(button).outlineStyle,
            x, y,
            outsideCircleHits: x < circle.left && document.elementFromPoint(x, y) === button,
        };
    });
    expect(metrics.hit).toEqual([44, 44]);
    expect(metrics.circle).toEqual([32, 32]);
    expect(metrics.glyph).toEqual([16, 16]);
    expect(metrics.ring).toEqual(['solid', '2px', '1px']);
    expect(metrics.outerRing).toBe('none');
    expect(metrics.outsideCircleHits).toBe(true);
    if (await page.evaluate(() => navigator.maxTouchPoints > 0)) {
        await page.touchscreen.tap(metrics.x, metrics.y);
    } else {
        await page.mouse.click(metrics.x, metrics.y);
    }
    await expect(popup).not.toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('mahimaps:shared-taxi-welcome'))).toBe('dismissed');
});
