import { expect, test, type Locator } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function fillDraft(form: Locator) {
    await form.getByPlaceholder('Pickup town').fill('Unawatuna');
    await form.getByPlaceholder('Your destination').fill('Udawalawe');
    await form.locator('[name=date]').fill('2027-12-15');
    await form.locator('[name=passengers]').selectOption('3');
}

test('The surf frame centers the headline and keeps the playback control separate from the request fields', async ({ page }) => {
    await page.goto('/');
    const hero = page.getByRole('region', { name: 'Share the Ride. Explore Sri Lanka.' });
    const scene = hero.locator('.home-arrival-scene');
    const title = hero.getByRole('heading', { level: 1 });
    const form = hero.getByRole('form', { name: 'Quick journey request' });
    const picture = scene.locator('img');
    const movie = scene.locator('video');
    const toggle = scene.getByRole('button', { name: 'Play hero video' });
    await expect(title).toHaveText('Share the Ride. Explore Sri Lanka.');
    await expect(movie).toHaveAttribute('poster', '/assets/images/home-hero-waves-shore.webp');
    await expect(movie.locator('source')).toHaveAttribute('src', '/assets/videos/home-hero-waves-shore.mp4');
    await picture.evaluate(async (image: HTMLImageElement) => { await image.decode(); });
    for (const width of [320, 390, 760, 1024, 1440]) {
        await page.setViewportSize({ width, height: 920 });
        await expect(toggle).toBeVisible();
        expect(await title.evaluate(el => ({ align: getComputedStyle(el).textAlign, breaks: el.querySelectorAll('br').length })), String(width))
            .toEqual({ align: 'center', breaks: 1 });
        const geometry = await form.evaluate(el => {
            const scene = el.closest('section')!.querySelector('.home-arrival-scene')!;
            const frame = scene.getBoundingClientRect();
            const control = scene.querySelector('button')!.getBoundingClientRect();
            const copy = scene.querySelector('h1')!.parentElement!.getBoundingClientRect();
            const bar = el.getBoundingClientRect();
            const fields = [...el.querySelectorAll('label')];
            const button = el.querySelector('button')!.getBoundingClientRect();
            return {
                fits: document.documentElement.scrollWidth <= innerWidth + 1,
                centeredAndClear: Math.abs((copy.left + copy.right - frame.left - frame.right) / 2) <= 1
                    && (innerWidth >= 741 ? control.top >= copy.bottom : control.bottom <= copy.top),
                visiblePauseBounds: control.top >= frame.top && control.bottom <= bar.top
                    && control.left >= frame.left + frame.width * .5 && control.right < frame.right,
                clearWhiteFields: fields.every(field => getComputedStyle(field).borderTopWidth === '0px' && getComputedStyle(field.querySelector('span')!).color === 'rgb(242, 245, 243)'),
                singleRow: Math.abs(button.top + button.height / 2 - (fields[0].getBoundingClientRect().top + fields[0].getBoundingClientRect().height / 2)) < 1,
                dateWidth: fields[2].querySelector('input')!.getBoundingClientRect().width,
            };
        });
        expect(geometry.fits && geometry.centeredAndClear && geometry.visiblePauseBounds && geometry.clearWhiteFields, String(width)).toBe(true);
        expect(geometry.singleRow, String(width)).toBe(width >= 1024);
        expect(geometry.dateWidth, String(width)).toBeGreaterThan(120);
    }
    await form.getByPlaceholder('Pickup town').focus();
    const outline = await form.getByPlaceholder('Pickup town').evaluate(input => {
        const style = getComputedStyle(input.closest('label')!);
        return [style.outlineStyle, style.outlineWidth];
    });
    expect(outline).toEqual(['solid', '2px']);
});

test('The opening request hands off all four values to the existing form and never submits a request', async ({ page }) => {
    let posts = 0;
    page.on('request', request => { if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/requests') posts++; });
    await page.goto('/');
    const form = page.getByRole('form', { name: 'Quick journey request' });
    await fillDraft(form);
    await form.getByRole('button', { name: 'Request a ride' }).click();
    await expect(page).toHaveURL(/\/shared-taxi#request$/);
    await expect(page.getByLabel('Pickup town or city', { exact: true })).toHaveValue('Unawatuna');
    await expect(page.getByLabel('Destination town or city', { exact: true })).toHaveValue('Udawalawe');
    await expect(page.getByLabel('Travel date', { exact: true })).toHaveValue('2027-12-15');
    await expect(page.getByLabel('Adults', { exact: true })).toHaveValue('3');
    await expect(page.getByLabel('I agree to shared transportation')).not.toBeChecked();
    expect(await page.evaluate(() => location.search === "")).toBe(true);
    expect(posts).toBe(0);
});

test('An unavailable local draft shows the original clear fallback link', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
        const save = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
            if (this === sessionStorage && key === 'mahimaps:request') throw new Error('Synthetic storage failure');
            return save.call(this, key, value);
        };
    });
    const hero = page.locator('.home-arrival');
    const form = hero.getByRole('form', { name: 'Quick journey request' });
    await fillDraft(form);
    await form.getByRole('button', { name: 'Request a ride' }).click();
    await expect(hero.getByRole('alert')).toContainText('Your browser could not preserve this draft.');
    await expect(hero.getByRole('link', { name: 'Open the full form' })).toHaveAttribute('href', '/shared-taxi#request');
});
