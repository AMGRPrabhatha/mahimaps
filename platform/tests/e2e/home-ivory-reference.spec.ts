import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('The full-screen Home uses one desktop lens, real links and a separate other-page header', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Desktop glass composition has its own breakpoint.');
    await page.goto('/');
    const header = page.getByRole('banner');
    const nav = header.getByRole('navigation', { name: 'Main navigation' });

    for (const width of [1101, 1240, 1280, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        const geometry = await header.evaluate(el => {
            const frame = document.querySelector('.home-arrival-scene')!.getBoundingClientRect();
            const row = el.querySelector('.nav-row')!;
            const lens = row.getBoundingClientRect();
            const actions = el.querySelector('.nav-actions')!;
            const list = el.querySelector('.nav-links')!;
            const brand = el.querySelector('.brand')!;
            return {
                fullScene: frame.left <= 1 && frame.top <= 1 && frame.right >= innerWidth - 1 && frame.bottom >= innerHeight - 1,
                center: Math.abs(lens.x + lens.width / 2 - innerWidth / 2) <= 2,
                oneLens: getComputedStyle(row).backdropFilter.includes('blur')
                    && getComputedStyle(brand).backdropFilter === 'none' && getComputedStyle(actions).backdropFilter === 'none',
                allFit: brand.getBoundingClientRect().right < list.getBoundingClientRect().left
                    && actions.getBoundingClientRect().left > list.getBoundingClientRect().right
                    && document.documentElement.scrollWidth <= innerWidth + 1,
            };
        });
        expect(geometry, String(width)).toEqual({ fullScene: true, center: true, oneLens: true, allFit: true });
    }

    await expect(nav.getByRole('link')).toHaveCount(9);
    await expect(nav.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');
    expect(await nav.getByRole('link', { name: 'Home', exact: true }).evaluate(el => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)');
    await expect(header.getByRole('link', { name: 'My account', exact: true })).toHaveAttribute('href', '/login');
    await expect(header.getByRole('link', { name: 'Request a taxi', exact: true })).toHaveAttribute('href', '/shared-taxi#request');

    await page.evaluate(() => scrollTo({ top: 1250, behavior: 'instant' }));
    await expect(header).toHaveClass(/pastHero/);
    expect((await nav.boundingBox())!.y).toBeLessThan(45);
    expect(await header.locator('.nav-row').evaluate(el => getComputedStyle(el).backgroundColor)).toMatch(/18, 34, 43/);
    await nav.getByRole('link', { name: 'Tours', exact: true }).click();
    await expect(page).toHaveURL(/\/tours$/);
    await expect(header.getByRole('link', { name: 'Tours', exact: true })).toHaveAttribute('aria-current', 'page');
    expect(await header.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
});

test('Compact Home controls use independent glass with no painted or blurred joining bar', async ({ page }) => {
    for (const width of [320, 390, 874]) {
        await page.setViewportSize({ width, height: 720 });
        await page.goto('/');
        const header = page.getByRole('banner');
        const colors = await header.evaluate(el => {
            const frame = document.querySelector('.home-arrival-scene')!.getBoundingClientRect();
            const row = el.querySelector('.nav-row')!;
            const brand = el.querySelector('.brand')!;
            const button = el.querySelector('.menu-button')!;
            return {
                fills: frame.left <= 1 && frame.top <= 1 && frame.right >= innerWidth - 1,
                transparentGap: getComputedStyle(row).backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(row).backdropFilter === 'none',
                lenses: getComputedStyle(brand).backdropFilter.includes('blur') && getComputedStyle(button).backdropFilter.includes('blur'),
            };
        });
        expect(colors, String(width)).toEqual({ fills: true, transparentGap: true, lenses: true });
        await expect(header.getByRole('navigation', { name: 'Main navigation' })).toBeHidden();
    }
});

test('The editorial hero CTA focuses the existing on-page form, without booking or collecting new data', async ({ page }) => {
    await page.goto('/');
    const hero = page.locator('.home-arrival');
    const cta = hero.getByRole('link', { name: 'Request a Shared Taxi', exact: true });
    const form = hero.getByRole('form', { name: 'Quick journey request' });
    await expect(cta).toHaveAttribute('href', '#home-quick-request');
    expect(await cta.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(212, 236, 49)');
    expect(await hero.getByRole('heading', { level: 1 }).evaluate(el => getComputedStyle(el).fontFamily === getComputedStyle(document.body).fontFamily)).toBe(true);

    await cta.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/#home-quick-request$/);
    await expect(form).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(form.getByPlaceholder('Pickup town')).toBeFocused();
    await expect(form.getByRole('button', { name: 'Request a ride' })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('mahimaps:request'))).toBeNull();
});
