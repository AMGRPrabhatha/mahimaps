import { expect, test } from '@playwright/test';

const places = [
    ['Sigiriya', 'sigiriya'], ['Ella', 'ella'], ['Kandy', 'kandy'],
    ['Yala', 'yala'], ['Galle', 'galle'], ['Mirissa', 'mirissa'],
] as const;

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('the Home atlas directly follows the intro and the six places open real destination detail pages', async ({ page, request }) => {
    await page.goto('/#home-island-index');
    const atlas = page.getByRole('region', { name: 'Sri Lanka, at a glance.' });
    await expect(atlas).toBeVisible();
    await expect(page.locator('#shared-taxi-intro + #home-island-index')).toHaveCount(1);
    const list = atlas.getByRole('list', { name: 'Places to explore' });
    await expect(list.getByRole('listitem')).toHaveCount(places.length);
    await expect(atlas.locator('[aria-hidden="true"] svg[focusable="false"] [data-map-place]')).toHaveCount(places.length);
    for (const [title, slug] of places) {
        const place = list.getByRole('link', { name: title, exact: true });
        await expect(place).toHaveAttribute('href', `/destinations/${slug}`);
        await place.scrollIntoViewIfNeeded();
        await place.locator('img').evaluate((img: HTMLImageElement) => img.decode());
        expect((await request.get(`/destinations/${slug}`)).status()).toBe(200);
    }

    const ella = list.getByRole('link', { name: 'Ella', exact: true });
    await ella.focus();
    await expect(ella).toBeFocused();
    expect(await ella.evaluate(el => getComputedStyle(el).outlineWidth)).toBe('3px');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/destinations\/ella$/);
    await expect(page.getByRole('heading', { name: 'Ella', exact: true, level: 1 })).toBeVisible();
    await expect(page.locator('#home-island-index')).toHaveCount(0);
});

test('the central map has breathing room, with six reachable image links and no page overflow', async ({ page }) => {
    await page.goto('/#home-island-index');
    const section = page.getByRole('region', { name: 'Sri Lanka, at a glance.' });
    for (const width of [320, 360, 390, 430, 740, 760, 1024, 1440]) {
        await page.setViewportSize({ width, height: 940 });
        const measured = await section.evaluate(region => {
            const list = region.querySelector('ul')!;
            const map = region.querySelector('svg[focusable="false"]')!;
            const bounds = map.getBoundingClientRect();
            const coastline = map.querySelector(':scope > path')!.getBoundingClientRect();
            const tiles = Array.from(list.querySelectorAll('a')).map(link => ({
                box: link.getBoundingClientRect(),
                thumb: link.querySelector('img')!.parentElement!,
                label: document.getElementById(link.getAttribute('aria-labelledby')!)!,
            }));
            const labels = tiles.map(({ label }) => label.getBoundingClientRect());
            const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
            const mobile = columns === 2;
            return {
                columns,
                rounds: tiles.every(({ thumb }) => getComputedStyle(thumb).borderRadius === '50%'),
                fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
                palette: getComputedStyle(region).backgroundColor,
                sixGoodTargets: tiles.length === 6 && tiles.every(({ box }, i) => box.height >= 44 && box.width > 105
                    && labels[i].right <= box.right && labels[i].left > box.left && labels[i].height > 0),
                noMapOverlap: mobile ? tiles.every(({ box }) => box.top > bounds.bottom - 1)
                    // Faint ocean can extend behind the rows; the island outline itself must be clear.
                    : tiles.every(({ box }, i) => i % 2 === 0 ? box.right + 12 <= coastline.left : box.left - 12 >= coastline.right),
            };
        });
        expect(measured, String(width)).toEqual({
            columns: width <= 740 ? 2 : 3, rounds: true, fits: true, palette: 'rgb(255, 255, 255)',
            sixGoodTargets: true, noMapOverlap: true,
        });
    }
});
