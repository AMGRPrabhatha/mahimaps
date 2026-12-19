import { expect, test } from '@playwright/test';

const names = ['Sigiriya Rock Fortress', 'Mirissa Beach', 'Ella Hills', 'Galle Fort', 'Nine Arch Bridge', 'Temple of the Tooth'];

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Home uses six distinct gallery photos and leaves the dedicated Gallery untouched', async ({ page }) => {
    await page.goto('/');
    const section = page.getByRole('region', { name: 'A little glimpse of what’s waiting.' });
    const wall = section.getByRole('list', { name: 'Travel gallery preview' });
    await expect(wall.getByRole('listitem')).toHaveCount(names.length);
    expect(await wall.getByRole('link').allTextContents()).toEqual(names);

    const sources: string[] = [];
    for (const name of names) {
        const link = wall.getByRole('link', { name, exact: true });
        await expect(link).toHaveAttribute('href', '/gallery');
        await link.scrollIntoViewIfNeeded();
        sources.push(await link.locator('img').evaluate(async (img: HTMLImageElement) => {
            await img.decode();
            const url = new URL(img.currentSrc);
            return url.searchParams.get('url') ?? url.pathname;
        }));
    }
    expect(new Set(sources).size).toBe(names.length);
    expect(sources[2]).toBe('/assets/images/destination-ella.webp');
    expect(sources[4]).toBe('/assets/images/ella-nine-arch.webp');
    await expect(section.getByRole('link', { name: 'View full gallery' })).toHaveAttribute('href', '/gallery');
    const last = wall.getByRole('link', { name: names.at(-1), exact: true });
    await last.focus();
    await expect(last).toBeFocused();
    expect(await last.evaluate(el => getComputedStyle(el).outlineWidth)).toBe('3px');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/gallery$/);
    await expect(page.getByRole('searchbox', { name: 'Find a moment' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'View Beach Portrait with a Snake' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'View Red Mosque of Pettah' })).toBeVisible();
    await expect(page.locator('#home-postcards')).toHaveCount(0);
});

test('Home postcards form an edge-to-edge square-corner wall with opposing wide tiles', async ({ page }) => {
    await page.goto('/#home-postcards');
    const wall = page.getByRole('list', { name: 'Travel gallery preview' });
    await expect(wall.locator('[data-mobile-rail]')).toHaveCount(0);

    for (const width of [320, 390, 430, 740, 760, 1440, 2048]) {
        await page.setViewportSize({ width, height: 900 });
        const layout = await wall.evaluate(list => {
            const styles = getComputedStyle(list);
            const bounds = list.getBoundingClientRect();
            const anchors = Array.from(list.querySelectorAll('a'));
            const captionStyles = anchors.map(link => getComputedStyle(document.getElementById(link.getAttribute('aria-labelledby')!)!));
            const frames = anchors.map(link => {
                const { left, right, top, bottom, width, height } = link.getBoundingClientRect();
                return { left, right, top, bottom, width, height };
            });
            return {
                columns: styles.gridTemplateColumns.split(' ').length,
                rows: styles.gridTemplateRows.split(' ').length,
                gap: styles.gap,
                squareCorners: anchors.every(link => getComputedStyle(link).borderTopLeftRadius === '0px'),
                whiteSerifTitlesWithoutChips: captionStyles.every(style => style.color === 'rgb(255, 255, 255)'
                    && style.fontFamily.includes('Georgia') && style.backgroundColor === 'rgba(0, 0, 0, 0)'),
                titlesInside: anchors.every((anchor, i) => {
                    const title = document.getElementById(anchor.getAttribute('aria-labelledby')!)!.getBoundingClientRect();
                    const tile = frames[i];
                    return title.left > tile.left && title.right < tile.right && title.top >= tile.top && title.bottom < tile.bottom;
                }),
                fitsViewport: document.documentElement.scrollWidth <= innerWidth + 1 && list.scrollWidth <= list.clientWidth + 1,
                edgeToEdge: Math.abs(bounds.left) < 1 && Math.abs(bounds.right - document.documentElement.clientWidth) < 1,
                frames,
            };
        });
        expect(layout, String(width)).toMatchObject({
            columns: width <= 740 ? 2 : 4,
            rows: width <= 740 ? 4 : 3,
            gap: '2px',
            squareCorners: true, whiteSerifTitlesWithoutChips: true, titlesInside: true, fitsViewport: true, edgeToEdge: true,
        });
        const [first, second, third, fourth, fifth, sixth] = layout.frames;
        if (width > 740) {
            expect(third.top).toBe(first.top);
            expect(third.left).toBeCloseTo(second.right + 2, 1);
            expect(fourth.top).toBeCloseTo(first.bottom + 2, 1);
            expect(fourth.left).toBe(first.left);
            expect(fourth.width).toBeCloseTo(third.width, 1);
            expect(third.width).toBeCloseTo(first.width * 2 + 2, 1);
            expect(fifth.top).toBeCloseTo(third.bottom + 2, 1);
            expect(sixth.top).toBeCloseTo(fifth.top, 1);
        } else {
            expect(first.width).toBe(fourth.width);
            expect(first.width).toBeCloseTo(second.width * 2 + 2, 1);
            expect(second.top).toBe(third.top);
            expect(fifth.top).toBe(sixth.top);
        }
    }
});

test('one to five supplied photos fill their own wall without creating empty slots', async ({ page }) => {
    for (const width of [320, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const count of [1, 2, 3, 4, 5]) {
            await page.goto(`/?wall-fixture=${width}-${count}#home-postcards`);
            const wall = page.getByRole('list', { name: 'Travel gallery preview' });
            // Layout fixture only: simulate the rendered children when the published feed is sparse.
            const layout = await wall.evaluate((list, count) => {
                Array.from(list.children).slice(count).forEach(item => item.remove());
                (list as HTMLElement).dataset.count = String(count);
                const grid = getComputedStyle(list);
                const columns = grid.gridTemplateColumns.split(' ').map(parseFloat);
                const rows = grid.gridTemplateRows.split(' ').map(parseFloat);
                const bounds = list.getBoundingClientRect();
                const gap = parseFloat(grid.gap);
                const boxes = Array.from(list.children).map(item => item.getBoundingClientRect());
                const allSlotsFilled = rows.every((height, row) => columns.every((width, column) => {
                    const x = bounds.left + columns.slice(0, column).reduce((a, b) => a + b + gap, 0) + width / 2;
                    const y = bounds.top + rows.slice(0, row).reduce((a, b) => a + b + gap, 0) + height / 2;
                    return boxes.some(box => x > box.left && x < box.right && y > box.top && y < box.bottom);
                }));
                return {
                    links: list.querySelectorAll('a[href="/gallery"]').length,
                    allSlotsFilled,
                    fits: document.documentElement.scrollWidth <= innerWidth + 1,
                };
            }, count);
            expect(layout, `${width}px, ${count} supplied`).toEqual({ links: count, allSlotsFilled: true, fits: true });
        }
    }
});
