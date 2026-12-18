import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Shared Taxi welcome waits approximately five seconds, focuses close, and stays dismissed', async ({ page }) => {
    await page.goto('/');
    const popup = page.getByRole('dialog', { name: 'Share the ride. See more of Sri Lanka.' });
    await expect(popup).not.toBeVisible();
    await page.clock.fastForward(3_800);
    await expect(popup).not.toBeVisible();
    await page.clock.fastForward(1_500);
    await expect(popup).toBeVisible();
    await expect(popup.getByRole('button', { name: 'Close Shared Taxi introduction' })).toBeFocused();
    expect(await popup.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await popup.locator('img').evaluate(async (img: HTMLImageElement) => { await img.decode(); });
    await page.keyboard.press('Escape');
    await expect(popup).not.toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
    await page.reload();
    await page.clock.fastForward(5_500);
    await expect(popup).not.toBeVisible();
});

test('welcome request CTA opens the existing form and does not reopen over the request', async ({ page }) => {
    await page.goto('/');
    const popup = page.getByRole('dialog');
    await expect(popup).not.toBeVisible();
    await page.clock.fastForward(5_500);
    await expect(popup).toBeVisible();
    await popup.getByRole('link', { name: 'Request a Shared Taxi' }).click();
    await expect(page).toHaveURL(/\/shared-taxi#request$/);
    await expect(page.getByLabel('Pickup town or city', { exact: true })).toBeVisible();
    await page.clock.fastForward(5_500);
    await expect(popup).not.toBeVisible();
});

test('welcome does not interrupt a draft or survive leaving a public page for sign-in', async ({ page }) => {
    await page.goto('/');
    const pickup = page.getByPlaceholder('Pickup town');
    await pickup.fill('Synthetic pickup');
    await pickup.blur();
    await page.clock.fastForward(6_000);
    await expect(page.locator('.shared-welcome')).not.toBeVisible();
    await expect(pickup).toHaveValue('Synthetic pickup');
    await page.goto('/gallery');
    await page.clock.fastForward(3_000);
    await page.getByRole('contentinfo').getByRole('link', { name: 'My Account', exact: true }).click();
    await expect(page).toHaveURL(/\/login$|\/login\?|\/account$/);
    await page.clock.fastForward(6_000);
    await expect(page.locator('.shared-welcome')).not.toBeVisible();
    await page.goto('/shared-taxi#request');
    await page.clock.fastForward(6_000);
    await expect(page.locator('.shared-welcome')).not.toBeVisible();
});
