import { expect, test } from '@playwright/test';

const names = ['Sigiriya Rock Fortress', 'Mirissa Beach', 'Ella Hills', 'Galle Fort', 'Nine Arch Bridge'];

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Home postcards retain the five gallery links and leave the dedicated Gallery untouched', async ({ page }) => {
    await page.goto('/');
    const section = page.getByRole('region', { name: 'A little glimpse of what’s waiting.' });
    const mosaic = section.getByRole('list', { name: 'Travel gallery preview' });
    await expect(mosaic.getByRole('listitem')).toHaveCount(names.length);
    for (const name of names) {
        const link = mosaic.getByRole('link', { name, exact: true });
        await expect(link).toHaveAttribute('href', '/gallery');
        await link.scrollIntoViewIfNeeded();
        await link.locator('img').evaluate(async (img: HTMLImageElement) => { await img.decode(); });
    }
    await expect(section.getByRole('link', { name: 'View full gallery' })).toHaveAttribute('href', '/gallery');
    const last = mosaic.getByRole('link', { name: 'Nine Arch Bridge', exact: true });
    await last.focus();
    await expect(last).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/gallery$/);
    await expect(page.getByRole('searchbox', { name: 'Find a moment' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'View Beach Portrait with a Snake' })).toBeVisible();
    await expect(page.locator('#home-postcards')).toHaveCount(0);
});

test('The mobile gallery is a static mosaic with compact captions inside the photos', async ({ page }) => {
    await page.goto('/#home-postcards');
    const mosaic = page.getByRole('list', { name: 'Travel gallery preview' });
    await expect(mosaic.locator('[data-mobile-rail]')).toHaveCount(0);

    for (const width of [320, 390, 760, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await mosaic.evaluate(list => {
            const cols = getComputedStyle(list).gridTemplateColumns.split(' ');
            const bounds = Array.from(list.querySelectorAll('a')).map(link => {
                const tile = link.getBoundingClientRect();
                const caption = link.querySelector('[aria-hidden="true"]')!.parentElement!.getBoundingClientRect();
                return { tile, caption };
            });
            return {
                columns: cols.length,
                allCaptionsOnImages: bounds.every(({ tile, caption }) =>
                    caption.width > 0 && caption.width < tile.width && caption.left > tile.left
                    && caption.right < tile.right && caption.top >= tile.top && caption.bottom < tile.bottom),
                fitsViewport: document.documentElement.scrollWidth <= innerWidth + 1 && list.scrollWidth <= list.clientWidth + 1,
            };
        }), String(width)).toEqual({ columns: width <= 680 ? 2 : 3, allCaptionsOnImages: true, fitsViewport: true });
    }
});
