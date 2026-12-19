import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('The inset Home frame uses the same desktop lens, real links and a separate other-page header', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Desktop glass composition has its own breakpoint.');
    await page.goto('/');
    const header = page.getByRole('banner');
    const nav = header.getByRole('navigation', { name: 'Main navigation' });

    for (const width of [1101, 1240, 1280, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        const geometry = await header.evaluate(el => {
            const scene = document.querySelector('.home-arrival-scene')!;
            const frame = scene.getBoundingClientRect();
            const radius = parseFloat(getComputedStyle(scene).borderRadius);
            const row = el.querySelector('.nav-row')!;
            const lens = row.getBoundingClientRect();
            const actions = el.querySelector('.nav-actions')!;
            const list = el.querySelector('.nav-links')!;
            const brand = el.querySelector('.brand')!;
            return {
                cinematicScene: Math.abs(frame.width / innerWidth - .916667) < .001 && frame.top >= 10
                    && frame.height >= 450 && frame.height <= 525 && radius >= 24,
                glassOverFootage: lens.left > frame.left && lens.right < frame.right
                    && lens.top > frame.top && lens.bottom < frame.bottom,
                center: Math.abs(lens.x + lens.width / 2 - innerWidth / 2) <= 2,
                oneLens: getComputedStyle(row).backdropFilter.includes('blur')
                    && getComputedStyle(brand).backdropFilter === 'none' && getComputedStyle(actions).backdropFilter === 'none',
                allFit: brand.getBoundingClientRect().right < list.getBoundingClientRect().left
                    && actions.getBoundingClientRect().left > list.getBoundingClientRect().right
                    && document.documentElement.scrollWidth <= innerWidth + 1,
            };
        });
        expect(geometry, String(width)).toEqual({ cinematicScene: true, glassOverFootage: true, center: true, oneLens: true, allFit: true });
    }

    await expect(nav.getByRole('link')).toHaveCount(9);
    await expect(nav.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');
    expect(await nav.getByRole('link', { name: 'Home', exact: true }).evaluate(el => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)');
    await expect(header.getByRole('link', { name: 'My account', exact: true })).toHaveAttribute('href', '/login');
    await expect(header.getByRole('link', { name: 'Request a taxi', exact: true })).toHaveAttribute('href', '/shared-taxi#request');

    await page.evaluate(() => scrollTo({ top: 1250, behavior: 'instant' }));
    await expect(header).toHaveClass(/pastHero/);
    expect((await nav.boundingBox())!.y).toBeLessThan(65);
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
            const controls = [brand, button].map(control => control.getBoundingClientRect());
            return {
                inset: frame.left > 5 && Math.abs(frame.left + frame.right - innerWidth) <= 1,
                controlsOnFootage: controls.every(control => control.left > frame.left && control.right < frame.right
                    && control.top > frame.top && control.bottom < frame.bottom),
                transparentGap: getComputedStyle(row).backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(row).backdropFilter === 'none',
                lenses: getComputedStyle(brand).backdropFilter.includes('blur') && getComputedStyle(button).backdropFilter.includes('blur'),
            };
        });
        expect(colors, String(width)).toEqual({ inset: true, controlsOnFootage: true, transparentGap: true, lenses: true });
        await expect(header.getByRole('navigation', { name: 'Main navigation' })).toBeHidden();
    }
});

test('The centered copy has no extra CTA and the keyboard reaches all existing booking controls', async ({ page }) => {
    await page.goto('/');
    const hero = page.locator('.home-arrival');
    const form = hero.getByRole('form', { name: 'Quick journey request' });
    const copy = hero.getByRole('heading', { level: 1 }).locator('..');
    const playback = hero.getByRole('button', { name: 'Play hero video' });
    await expect(copy.getByRole('link')).toHaveCount(0);
    await expect(copy.getByRole('heading', { level: 1 })).toHaveText('Share the Ride. Explore Sri Lanka.');
    await expect(copy.locator('p')).toContainText('personally arranged by our local team.');
    expect(await copy.evaluate(el => getComputedStyle(el).fontFamily === getComputedStyle(document.body).fontFamily)).toBe(true);

    await playback.focus();
    await page.keyboard.press('Tab');
    await expect(form.getByPlaceholder('Pickup town')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(form.getByPlaceholder('Your destination')).toBeFocused();
    await page.keyboard.press('Tab');
    const date = form.locator('input[type=date]');
    await expect(date).toBeFocused();
    // Chromium can tab through the date segments and calendar within the one field.
    for (let n = 0; n < 5 && await date.evaluate(el => document.activeElement === el); n++) {
        await page.keyboard.press('Tab');
    }
    await expect(form.getByLabel('Travellers')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(form.getByRole('button', { name: 'Request a ride' })).toBeFocused();
    expect(await page.evaluate(() => sessionStorage.getItem('mahimaps:request'))).toBeNull();
});
