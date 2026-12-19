import { expect, test, type Locator, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

const editable = 'input:not([type=hidden],[type=checkbox],[type=radio],[type=button],[type=submit]), select, textarea';
async function expectControls(scope: Locator) {
    const controls = scope.locator(editable).filter({ visible: true });
    expect(await controls.count()).toBeGreaterThan(0);
    const undersized = await controls.evaluateAll(items => items.filter(el => parseFloat(getComputedStyle(el).fontSize) < 16).map(el => el.outerHTML));
    expect(undersized).toEqual([]);
}

async function expectNoPageOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
}

test('editable Customer controls stay at or above 16px on narrow screens without disabling zoom', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const routes = [
        ['/', '.quick-request'], ['/shared-taxi#request', '#request'], ['/private-transfers#request', '#request'],
        ['/contact', 'main'], ['/login', 'main'], ['/tours', 'main'], ['/destinations', 'main'], ['/gallery', 'main'],
    ];
    for (const [url, form] of routes) {
        await page.goto(url);
        const scope = page.locator(form);
        await expect(scope).toBeVisible();
        await expectControls(scope);
        await expectNoPageOverflow(page);
        const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
        expect(viewport).not.toMatch(/maximum-scale|user-scalable\s*=\s*no/);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const pickup = page.getByPlaceholder('Pickup town');
    await pickup.click();
    await expect(pickup).toBeFocused();
    const home = page.locator('.home-arrival');
    await expect(home.getByText('SRI LANKA, AT YOUR OWN PACE', { exact: true })).toHaveCount(0);
    await expect(home.getByText('Local knowledge. Shared journeys.', { exact: true })).toHaveCount(0);
    await expect(home.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(home.getByRole('button', { name: 'Request a ride', exact: true })).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText('Local knowledge. Shared journeys.');
    expect(await pickup.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    await expectNoPageOverflow(page);
});

test('phone menu fits a short screen, supports keyboard and backdrop, and keeps the original routes and CTA', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/destinations/galle');
    const header = page.getByRole('banner');
    const opener = header.getByRole('button', { name: 'Open navigation', exact: true });
    const brand = header.getByRole('link', { name: 'MahiMaps home' });
    const menu = header.getByRole('navigation', { name: 'Mobile navigation' });
    const left = (await brand.boundingBox())!, right = (await opener.boundingBox())!;
    expect(left.x + left.width).toBeLessThan(160);
    expect(right.x).toBeGreaterThan(160);
    expect(await header.getByRole('link', { name: 'Shared Taxi', exact: true }).count()).toBe(0);

    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(menu).toBeVisible();
    const drawer = page.getByRole('dialog', { name: 'MahiMaps menu' });
    await expect(drawer.getByRole('button', { name: 'Close navigation', exact: true })).toBeFocused();
    const sheet = (await drawer.boundingBox())!;
    expect(sheet.y).toBeCloseTo(0, 0);
    expect(sheet.x + sheet.width).toBeCloseTo(320, 0);
    expect(sheet.width).toBeCloseTo(320 * .86, 0);
    expect(sheet.height).toBeCloseTo(568, 0);
    await expect(menu.getByRole('link', { name: 'Destinations' })).toHaveAttribute('aria-current', 'location');
    expect(await menu.getByRole('link', { name: 'Home', exact: true }).evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeCloseTo(14.4, 1);
    await expect(menu.getByRole('link')).toHaveCount(11);
    expect(await menu.evaluate(el => el.getBoundingClientRect().right <= innerWidth && el.scrollWidth <= el.clientWidth)).toBe(true);
    await expectNoPageOverflow(page);
    await page.keyboard.press('Tab');
    await expect(menu.getByRole('link', { name: 'Home', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(opener).toBeFocused();

    await opener.click();
    await expect(menu).toBeVisible();
    await page.mouse.click(3, 130);
    await expect(menu).toBeHidden();
    await opener.click();
    const cta = menu.getByRole('link', { name: 'Request a Shared Taxi', exact: true });
    expect(await cta.evaluate(link => {
        const arrow = link.querySelector('svg')!.getBoundingClientRect();
        const bounds = link.getBoundingClientRect();
        return getComputedStyle(link).display === 'flex'
            && Math.abs(arrow.top + arrow.height / 2 - bounds.top - bounds.height / 2) <= 1;
    })).toBe(true);
    await cta.click();
    await expect(page).toHaveURL(/\/shared-taxi#request$/);
    await expect(menu).toBeHidden();
    await expect(page.getByLabel('Pickup town or city', { exact: true })).toBeVisible();
});

test('desktop Home utility and form keep real actions and original smaller desktop input type', async ({ page, isMobile }) => {
    test.skip(isMobile, 'The desktop regression requires a fine-pointer viewport.');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const header = page.getByRole('banner');
    await expect(header.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');
    const taxi = header.getByRole('link', { name: 'Request a taxi', exact: true });
    await expect(taxi).toHaveAttribute('href', '/shared-taxi#request');
    const heroButton = page.locator('.quick-request').getByRole('button', { name: 'Request a ride' });
    expect(await taxi.evaluate(el => getComputedStyle(el).backgroundImage)).toContain('gradient');
    expect(await heroButton.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 255, 255)');
    await expect(header.getByRole('button', { name: 'Open navigation' })).toHaveCount(0);
    expect(await page.getByPlaceholder('Pickup town').evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeCloseTo(13.92, 1);
    await expectNoPageOverflow(page);
});

test('compact navigation stays two independently sized glass controls before and after scrolling', async ({ page, isMobile }) => {
    // Exercise a phone-width touch viewport as well as the old 801–1100px fine-pointer gap.
    await page.setViewportSize({ width: isMobile ? 437 : 874, height: 812 });
    await page.goto('/');
    const header = page.getByRole('banner');
    const row = header.locator('.nav-row');
    const logo = header.getByRole('link', { name: 'MahiMaps home' });
    const menuButton = header.getByRole('button', { name: 'Open navigation', exact: true });
    const menu = header.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(logo).toBeVisible();
    await expect(menuButton).toBeVisible();
    await expect(header.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(0);
    const noPaint = async (surface: Locator) => expect(await surface.evaluate(node => {
        const css = getComputedStyle(node);
        return [css.backgroundColor, css.backgroundImage, css.backdropFilter, css.boxShadow, css.pointerEvents,
            getComputedStyle(node, '::before').content, getComputedStyle(node, '::after').content];
    })).toEqual(['rgba(0, 0, 0, 0)', 'none', 'none', 'none', 'none', 'none', 'none']);

    const initial = [(await logo.boundingBox())!, (await menuButton.boundingBox())!];
    for (const bounds of initial) expect(bounds.height).toBeGreaterThanOrEqual(44);
    const frame = (await page.locator('.home-arrival-scene').boundingBox())!;
    expect(initial[0].x).toBeCloseTo(16, 0);
    expect((isMobile ? 437 : 874) - initial[1].x - initial[1].width).toBeCloseTo(16, 0);
    if (isMobile) {
        expect(initial[0].y - frame.y).toBeCloseTo(4, 0);
        expect(initial[1].y + initial[1].height).toBeLessThan(frame.y + frame.height);
    } else {
        expect(frame.y).toBeGreaterThan(initial[0].y + initial[0].height);
    }
    await noPaint(header);
    await noPaint(row);

    await page.evaluate(() => window.scrollTo({ top: 365, behavior: 'instant' }));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    await expect(header).not.toHaveClass(/is-scrolled/);
    await noPaint(header);
    await noPaint(row);
    const after = [(await logo.boundingBox())!, (await menuButton.boundingBox())!];
    for (const [i, bounds] of after.entries()) {
        for (const key of ['x', 'y', 'width', 'height'] as const) expect(bounds[key]).toBeCloseTo(initial[i][key], 0);
    }

    const centerIsPage = await row.evaluate(node => {
        const rect = node.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return !!hit && !node.closest('header')?.contains(hit);
    });
    expect(centerIsPage).toBe(true);
    await expectNoPageOverflow(page);
    await menuButton.focus();
    await page.keyboard.press('Enter');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(menu.getByRole('link', { name: 'Home', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(menuButton).toBeFocused();
    await menuButton.click();
    await expect(menu).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
    const beforeWheel = await page.evaluate(() => window.scrollY);
    await page.mouse.move(3, 240);
    await page.mouse.wheel(0, 450);
    expect(await page.evaluate(() => window.scrollY)).toBe(beforeWheel);
    await page.getByRole('dialog', { name: 'MahiMaps menu' }).getByRole('button', { name: 'Close navigation', exact: true }).click();
    await expect(menuButton).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
    expect(await page.evaluate(() => window.scrollY)).toBe(beforeWheel);
});
