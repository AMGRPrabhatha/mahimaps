import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Home places a one-photo About teaser in the old routes slot, between Destinations and Tours', async ({ page }) => {
    await page.goto('/');
    const story = page.getByRole('region', { name: 'Travel Sri Lanka with people who know it.' });
    await expect(story).toBeVisible();
    await expect(page.getByText('Coast to hills. Culture to wilderness.', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Inspirational routes' })).toHaveCount(0);
    await expect(story.locator('[data-mobile-rail]')).toHaveCount(0);
    const image = story.getByRole('img', { name: 'Four people pulling a line on a beach in front of breaking waves' });
    await expect(story.locator('img')).toHaveCount(1);
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(async (img: HTMLImageElement) => { await img.decode(); });
    const [destinations, about, tours] = await Promise.all([
        page.locator('#home-destinations').boundingBox(),
        story.boundingBox(),
        page.getByRole('heading', { name: 'Journeys worth taking.' }).boundingBox(),
    ]);
    expect(destinations!.y).toBeLessThan(about!.y);
    expect(about!.y).toBeLessThan(tours!.y);
    await expect(page.locator('#why-travel-with-us')).toBeVisible();
    const link = story.getByRole('link', { name: 'About MahiMaps' });
    await expect(story.getByRole('link')).toHaveCount(1);
    await expect(link).toHaveAttribute('href', '/about');
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('main .about-story img')).toHaveAttribute('alt', 'Four people pulling a line on a beach in front of breaking waves');
});

test('The About editorial copy and photo fit on native white at narrow and wide widths', async ({ page }) => {
    await page.goto('/#home-about');
    const story = page.locator('#home-about');
    const title = story.getByRole('heading', { level: 2 });
    const image = story.locator('img');
    for (const width of [320, 390, 760, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const headingBox = (await title.boundingBox())!, photoBox = (await image.boundingBox())!;
        if (width <= 760) expect(photoBox.y, String(width)).toBeGreaterThan(headingBox.y + headingBox.height);
        else expect(photoBox.x, String(width)).toBeGreaterThan(headingBox.x + headingBox.width);
        expect(photoBox.width / photoBox.height, String(width)).toBeCloseTo(1280 / 853, 1);
        expect(await story.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), String(width)).toBe(true);
    }
});
