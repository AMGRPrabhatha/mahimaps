import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Home reuses the standard white Shared Taxi header above the same rounded hero', async ({ page, isMobile }) => {
    test.skip(isMobile, 'The site uses its separate standard compact controls at mobile widths.');
    const header = page.getByRole('banner');
    const nav = header.getByRole('navigation', { name: 'Main navigation' });
    const appearance = () => header.evaluate(el => {
        const row = el.querySelector('.nav-row')!;
        const logo = row.querySelector('.brand img')!;
        const account = row.querySelector('.account-link')!;
        const action = row.querySelector('.nav-actions > .button')!;
        const sample = (node: Element) => {
            const style = getComputedStyle(node);
            const box = node.getBoundingClientRect();
            return [style.backgroundColor, style.backgroundImage, style.backdropFilter,
                style.borderBottomColor, style.borderBottomWidth, style.filter, style.color, box.x, box.y, box.width, box.height];
        };
        return { header: sample(el), row: sample(row), logo: sample(logo), account: sample(account), action: sample(action) };
    });

    for (const width of [1101, 1240, 1280, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        await page.goto('/shared-taxi');
        await page.evaluate(() => document.fonts.ready);
        const standard = await appearance();
        await page.goto('/');
        await page.evaluate(() => document.fonts.ready);
        expect(await appearance(), String(width)).toEqual(standard);
        const geometry = await header.evaluate(el => {
            const scene = document.querySelector('.home-arrival-scene')!;
            const frame = scene.getBoundingClientRect();
            const border = el.getBoundingClientRect();
            const styles = getComputedStyle(el);
            const radius = parseFloat(getComputedStyle(scene).borderRadius);
            return {
                cinematicScene: Math.abs(frame.width / innerWidth - .916667) < .001
                    && frame.height >= 450 && frame.height <= 525 && radius >= 24,
                aboveFootage: frame.top - border.bottom >= 20,
                standardWhite: styles.backgroundColor === 'rgba(255, 255, 255, 0.95)' && styles.borderBottomWidth === '1px'
                    && border.left === 0 && border.right >= innerWidth - 1,
                fits: document.documentElement.scrollWidth <= innerWidth + 1,
            };
        });
        expect(geometry, String(width)).toEqual({ cinematicScene: true, aboveFootage: true, standardWhite: true, fits: true });
    }

    await expect(nav.getByRole('link')).toHaveCount(9);
    const home = nav.getByRole('link', { name: 'Home', exact: true });
    await expect(home).toHaveAttribute('aria-current', 'page');
    expect(await home.evaluate(el => {
        const css = getComputedStyle(el, '::after');
        return [getComputedStyle(el).color, css.height, css.backgroundColor];
    })).toEqual(['rgb(37, 43, 37)', '2px', 'rgb(48, 56, 47)']);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    const account = header.getByRole('link', { name: 'My account', exact: true });
    await expect(account).toHaveAttribute('href', '/login');
    await expect(account.getByText('My account', { exact: true })).toBeVisible();
    const request = header.getByRole('link', { name: 'Request a taxi', exact: true });
    await expect(request).toHaveAttribute('href', '/shared-taxi#request');

    await page.evaluate(() => scrollTo({ top: 1250, behavior: 'instant' }));
    await expect(header).toHaveClass(/is-scrolled/);
    expect((await nav.boundingBox())!.y).toBeLessThan(25);
    await request.click();
    await expect(page).toHaveURL(new URL('/shared-taxi#request', page.url()).href);
    await expect(nav.getByRole('link', { name: 'Shared Taxi', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByLabel('Pickup town or city', { exact: true })).toBeVisible();
});

test('Home uses the same independent compact navigation controls as Shared Taxi', async ({ page }) => {
    const header = page.getByRole('banner');
    const compactStyle = () => header.evaluate(el => {
        const row = el.querySelector('.nav-row')!;
        const controls = [row.querySelector('.brand')!, row.querySelector('.menu-button')!];
        const paint = getComputedStyle(row);
        return {
            gap: [paint.backgroundColor, paint.backdropFilter, paint.boxShadow, paint.pointerEvents],
            controls: controls.map(control => {
                const style = getComputedStyle(control);
                const box = control.getBoundingClientRect();
                return [style.backgroundImage, style.borderColor, style.color, box.x, box.y, box.width, box.height];
            }),
        };
    });
    for (const width of [320, 390, 430, 874]) {
        await page.setViewportSize({ width, height: 720 });
        await page.goto('/shared-taxi');
        const standard = await compactStyle();
        expect(await header.evaluate(el => getComputedStyle(el).marginBottom)).toBe(width <= 700 ? '-50px' : '17px');
        await page.goto('/');
        await expect(header.getByRole('navigation', { name: 'Main navigation' })).toBeHidden();
        const frame = (await page.locator('.home-arrival-scene').boundingBox())!;
        const controls = (await header.locator('.nav-row').boundingBox())!;
        const home = await compactStyle();
        if (width <= 740) {
            expect(controls.y - frame.y, String(width)).toBeCloseTo(4, 0);
            expect(controls.y + controls.height, String(width)).toBeLessThan(frame.y + frame.height);
            // Each page aligns the same control design to its own existing photo width.
            const design = (control: (string | number)[]) => control.filter((_, index) => index !== 3 && index !== 4);
            expect(home.controls.map(design), String(width)).toEqual(standard.controls.map(design));
        } else {
            expect(frame.y - controls.y - controls.height, String(width)).toBeCloseTo(17, 0);
            expect(home.controls, String(width)).toEqual(standard.controls);
        }
        expect(home.gap).toEqual(standard.gap);
        expect(home.gap).toEqual(['rgba(0, 0, 0, 0)', 'none', 'none', 'none']);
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
