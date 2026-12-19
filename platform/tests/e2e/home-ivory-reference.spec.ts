import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Home keeps real links in a floating centered capsule and other desktop routes retain their header', async ({ page, isMobile }) => {
    test.skip(isMobile, 'The reference capsule is desktop-only; compact navigation has its own tests.');
    await page.goto('/');
    const header = page.getByRole('banner');
    const nav = header.getByRole('navigation', { name: 'Main navigation' });

    for (const width of [1101, 1240, 1280, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        const geometry = await header.evaluate(el => {
            const frame = document.querySelector('.home-arrival-scene')!.getBoundingClientRect();
            const nav = el.querySelector('.nav-links')!.getBoundingClientRect();
            const brand = el.querySelector('.brand')!.getBoundingClientRect();
            const actions = el.querySelector('.nav-actions')!.getBoundingClientRect();
            return {
                noBar: getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(el).pointerEvents === 'none',
                centered: Math.abs(nav.x + nav.width / 2 - innerWidth / 2) <= 2,
                inScene: nav.top > frame.top + 8 && nav.bottom < frame.bottom && brand.right < nav.left && actions.left > nav.right,
                fits: document.documentElement.scrollWidth <= innerWidth + 1,
            };
        });
        expect(geometry, String(width)).toEqual({ noBar: true, centered: true, inScene: true, fits: true });
    }

    await expect(nav.getByRole('link')).toHaveCount(9);
    await expect(nav.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');
    expect(await nav.getByRole('link', { name: 'Home', exact: true }).evaluate(el => getComputedStyle(el).backgroundColor))
        .toBe('rgb(32, 27, 23)');
    await expect(header.getByRole('link', { name: 'My account', exact: true })).toHaveAttribute('href', '/login');
    await expect(header.getByRole('link', { name: 'Request a taxi', exact: true })).toHaveAttribute('href', '/shared-taxi#request');

    await page.evaluate(() => scrollTo({ top: 760, behavior: 'instant' }));
    await expect(header).toHaveClass(/is-scrolled/);
    expect((await nav.boundingBox())!.y).toBeLessThan(45);
    expect(await nav.evaluate(el => getComputedStyle(el).backgroundColor)).toMatch(/255, 250, 243/);
    await nav.getByRole('link', { name: 'Tours', exact: true }).click();
    await expect(page).toHaveURL(/\/tours$/);
    await expect(header.getByRole('link', { name: 'Tours', exact: true })).toHaveAttribute('aria-current', 'page');
    expect(await header.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
});

test('The editorial hero CTA focuses the existing on-page form, without booking or collecting new data', async ({ page }) => {
    await page.goto('/');
    const hero = page.locator('.home-arrival');
    const cta = hero.getByRole('link', { name: 'Request a Shared Taxi', exact: true });
    const form = hero.getByRole('form', { name: 'Quick journey request' });
    await expect(cta).toHaveAttribute('href', '#home-quick-request');
    expect(await cta.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(32, 27, 23)');
    expect(await hero.getByRole('heading', { level: 1 }).evaluate(el => getComputedStyle(el).fontFamily)).toContain('Georgia');

    await cta.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/#home-quick-request$/);
    await expect(form).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(form.getByPlaceholder('Pickup town')).toBeFocused();
    await expect(form.getByRole('button', { name: 'Request a ride' })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('mahimaps:request'))).toBeNull();
});
