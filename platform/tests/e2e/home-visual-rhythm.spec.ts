import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Home keeps the booking hero and carousel without repeating the lead, and gives service links a static index', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Share the Ride. Explore Sri Lanka.');
    await expect(page.getByPlaceholder('Pickup town')).toBeVisible();
    const firstSlide = page.locator('.hero-slide').first();
    await expect(firstSlide.getByRole('heading')).toHaveText('Go together. Book separately.');
    await expect(firstSlide.getByRole('link', { name: 'Request a Shared Taxi' })).toHaveAttribute('href', '/shared-taxi#request');
    const index = page.locator('#shared-taxi-intro');
    await expect(index.locator('[data-mobile-rail]')).toHaveCount(0);
    const choices = index.getByRole('list', { name: 'Travel categories' });
    for (const [name, path] of [['Shared Taxi', '/shared-taxi'], ['Private & airport transfers', '/private-transfers'], ['Personalized island tours', '/tours']]) {
        await expect(choices.getByRole('link', { name, exact: true })).toHaveAttribute('href', path);
    }
    await index.getByRole('link', { name: 'Private & airport transfers', exact: true }).click();
    await expect(page).toHaveURL(/\/private-transfers$/);
});

test('Tours keeps search, all categories, more results and real detail links in the new editorial layout', async ({ page }) => {
    await page.goto('/#home-tour-index');
    const tours = page.locator('#home-tour-index');
    const links = tours.locator('a[href^="/tours/"]');
    const search = tours.getByRole('searchbox', { name: 'Find your next journey' });
    await expect(links).toHaveCount(3);
    await tours.getByRole('button', { name: 'Show more tours' }).click();
    await expect(links).toHaveCount(9);
    await tours.getByRole('combobox', { name: 'Tour category' }).selectOption('Hill Country');
    await expect(links.first()).toHaveAttribute('href', '/tours/kandy-highlands');
    await search.fill('nothing matches this query');
    await expect(tours.getByText('No published journeys match your search.', { exact: false })).toBeVisible();
    await search.fill('');
    await tours.getByRole('combobox', { name: 'Tour category' }).selectOption('');
    await search.fill('Ella');
    await expect(links.first()).toHaveAttribute('href', '/tours/ella-scenic-ride');
    await links.first().click();
    await expect(page).toHaveURL(/\/tours\/ella-scenic-ride$/);
    await expect(page.locator('main h1')).toBeVisible();
});

test('Process, contact and FAQ keep their actions with no horizontal layout break', async ({ page }) => {
    await page.goto('/#home-journey-process');
    const process = page.locator('#home-journey-process');
    const steps = process.getByRole('list', { name: 'How your booking works' });
    await expect(steps.getByRole('listitem')).toHaveCount(4);
    await expect(process.getByRole('heading', { name: 'Your own quotation' })).toBeVisible();
    await expect(process.locator('[data-mobile-rail]')).toHaveCount(0);
    const image = process.getByRole('img', { name: 'Illustration of a white passenger van on a palm-lined Sri Lankan coastal road' });
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(async (img: HTMLImageElement) => { await img.decode(); });
    const contact = page.locator('#home-contact');
    await expect(contact.getByLabel('Your name')).toBeVisible();
    await expect(contact.getByLabel('Enquiry category')).toBeVisible();
    await expect(contact.getByRole('button', { name: 'Send enquiry' })).toBeDisabled();
    await expect(contact.locator('a[href^="mailto:"]')).toHaveCount(1);
    await expect(contact.locator('a[href^="tel:"]')).toHaveCount(1);
    const faq = page.locator('#home-faq');
    const first = faq.locator('details').first();
    await first.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(first).toHaveAttribute('open', '');
    await expect(first.getByText(/No. Our team manually arranges/)).toBeVisible();
    await expect(faq.getByRole('link', { name: 'All your questions' })).toHaveAttribute('href', '/faq');
    await expect(faq.getByRole('link', { name: 'Request a Shared Taxi' })).toHaveAttribute('href', '/shared-taxi#request');
    for (const width of [320, 390, 760, 1024, 1440]) {
        await page.setViewportSize({ width, height: 920 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), String(width)).toBe(true);
        expect(await contact.getByLabel('Your name').evaluate(input => parseFloat(getComputedStyle(input).fontSize)), String(width)).toBeGreaterThanOrEqual(width <= 760 ? 16 : 13);
    }
    await process.getByRole('link', { name: 'Request a Shared Taxi' }).click();
    await expect(page).toHaveURL(/\/shared-taxi#request$/);
    await expect(page.locator('#request')).toBeVisible();
});

test('Home photo covers remain unboxed, filters reset, and decorative rules stay absent', async ({ page }) => {
    await page.goto('/#home-tour-index');
    const tours = page.locator('#home-tour-index');
    const toolbar = tours.getByRole('group', { name: 'Tour filters' });
    const search = toolbar.getByRole('searchbox', { name: 'Find your next journey' });
    const category = toolbar.getByRole('combobox', { name: 'Tour category' });
    const list = tours.getByRole('list', { name: 'Tours to explore' });
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await expect(list.getByRole('link', { name: 'Sigiriya & Dambulla' })).toHaveAttribute('href', '/tours/sigiriya-dambulla');
    await expect(list.getByRole('link', { name: 'Kandy Highlands' })).toHaveAttribute('href', '/tours/kandy-highlands');
    await expect(list.getByRole('link', { name: 'Ella Scenic Journey' })).toHaveAttribute('href', '/tours/ella-scenic-ride');
    const first = list.getByRole('link').first();
    await first.focus();
    await expect(first).toBeFocused();
    for (const width of [320, 390, 760, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await first.evaluate(el => [getComputedStyle(el).backgroundColor, getComputedStyle(el).outlineWidth])).toEqual(['rgba(0, 0, 0, 0)', '3px']);
        expect(await toolbar.evaluate(el => [getComputedStyle(el).borderTopWidth, getComputedStyle(el).borderBottomWidth])).toEqual(['0px', '0px']);
        expect(await search.evaluate(input => [getComputedStyle(input).borderTopWidth, getComputedStyle(input).fontSize])).toEqual(['1px', '16px']);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), String(width)).toBe(true);
    }
    const homeLineCheck = await page.evaluate(() => {
        const rows = ['#home-journey-process', '#shared-taxi-intro ol', '#shared-taxi-intro ol li', '#home-faq details'];
        const clear = rows.every(selector => {
            const el = document.querySelector(selector)!;
            const css = getComputedStyle(el);
            return css.borderTopWidth === '0px' && css.borderBottomWidth === '0px';
        });
        return clear && getComputedStyle(document.querySelector('#home-journey-process ol li')!, '::before').content === 'none';
    });
    expect(homeLineCheck).toBe(true);
    await category.selectOption('Hill Country');
    await search.fill('nothing matches this query');
    await expect(toolbar.getByRole('status')).toHaveText('0 journeys to explore');
    await tours.getByRole('button', { name: 'Clear filters' }).click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');
    await expect(category).toHaveValue('');
    await expect(toolbar.getByRole('status')).toHaveText('12 journeys to explore');
    await expect(list.getByRole('listitem')).toHaveCount(3);
});
