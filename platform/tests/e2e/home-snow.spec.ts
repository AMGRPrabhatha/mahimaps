import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
});

test('Home snowfall continues past five seconds with staggered flakes and no blocked booking controls', async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: isMobile ? 320 : 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const snow = page.locator('.home-arrival-scene [data-home-snow]');
    await expect(snow).toHaveAttribute('aria-hidden', 'true');
    await expect(snow).toHaveAttribute('data-running', 'true');
    const tracks = await snow.evaluate(layer => {
        const animations = layer.getAnimations({ subtree: true });
        const timings = animations.map(track => track.effect!.getTiming());
        return {
            count: animations.length,
            loop: timings.every(timing => timing.iterations === Infinity),
            staggered: new Set(timings.map(timing => timing.delay)).size > 10,
            speeds: new Set(timings.map(timing => timing.duration)).size > 10,
            pointerEvents: getComputedStyle(layer).pointerEvents,
            fit: document.documentElement.scrollWidth <= innerWidth,
        };
    });
    expect(tracks).toEqual({
        count: isMobile ? 16 : 28, loop: true, staggered: true, speeds: true, pointerEvents: 'none', fit: true,
    });

    const elapsed = () => snow.evaluate(layer => layer.getAnimations({ subtree: true }).map(track => Number(track.currentTime)));
    await expect.poll(async () => Math.min(...await elapsed()), { timeout: 9000 }).toBeGreaterThanOrEqual(5250);
    const prior = await elapsed();
    await expect.poll(async () => (await elapsed())[0]).toBeGreaterThan(prior[0] + 130);
    const picture = await snow.evaluate(layer => ({
        active: layer.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length,
        wrapped: layer.getAnimations({ subtree: true }).some(a => Number(a.effect!.getComputedTiming().currentIteration) > 0),
        visible: [...layer.children].filter(el => Number(getComputedStyle(el).opacity) > .2).length,
    }));
    expect(picture.active).toBe(tracks.count);
    expect(picture.wrapped).toBe(true);
    expect(picture.visible).toBeGreaterThan(6);

    const form = page.getByRole('form', { name: 'Quick journey request' });
    const pickup = form.getByPlaceholder('Pickup town');
    if (isMobile) await pickup.tap(); else await pickup.click();
    await expect(pickup).toBeFocused();
});

test('the compact snowfall button pauses and resumes independently, remembers the tab preference and suspends offscreen', async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: isMobile ? 390 : 1440, height: 900 });
    await page.goto('/');
    const snow = page.locator('[data-home-snow]');
    const pause = page.getByRole('button', { name: 'Pause snowfall', exact: true });
    const resume = page.getByRole('button', { name: 'Resume snowfall', exact: true });
    const video = page.locator('.home-arrival-video');
    const playback = page.getByRole('button', { name: /hero video/ });
    const button = (await pause.boundingBox())!;
    const play = (await playback.boundingBox())!;
    expect(button.width).toBe(44);
    expect(button.height).toBe(44);
    expect(play.x - (button.x + button.width)).toBeGreaterThanOrEqual(4);
    expect(button.y).toBeCloseTo(play.y, 1);
    await expect(snow).toHaveAttribute('data-running', 'true');
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(false);
    await pause.focus();
    expect(await pause.evaluate(el => getComputedStyle(el).outlineWidth)).toBe('2px');
    await page.keyboard.press('Enter');
    await expect(resume).toBeFocused();
    await expect(snow).toHaveAttribute('data-running', 'false');
    await expect.poll(() => snow.evaluate(el => el.getAnimations({ subtree: true }).every(a => a.playState === 'paused'))).toBe(true);
    expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(false);
    const first = await snow.evaluate(el => Number(el.getAnimations({ subtree: true })[0].currentTime));
    await page.waitForTimeout(250);
    expect(await snow.evaluate(el => Number(el.getAnimations({ subtree: true })[0].currentTime))).toBe(first);

    await page.reload();
    await expect(resume).toBeVisible();
    await expect(snow).toHaveAttribute('data-running', 'false');
    if (isMobile) await resume.tap(); else await resume.click();
    await expect(pause).toBeVisible();
    await expect(snow).toHaveAttribute('data-running', 'true');

    await page.evaluate(() => scrollTo({ top: 1300, behavior: 'instant' }));
    await expect(snow).toHaveAttribute('data-running', 'false');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect(snow).toHaveAttribute('data-running', 'true');

    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(snow).toHaveAttribute('data-running', 'false');
    await page.evaluate(() => {
        Reflect.deleteProperty(document, 'hidden');
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(snow).toHaveAttribute('data-running', 'true');
});

test('Reduce Motion and forced colors hide snow and its switch; non-Home routes never include it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const decoration = page.locator('[data-home-snow]');
    await expect(decoration).toHaveCount(1);
    await expect(decoration).toBeHidden();
    await expect(page.getByRole('button', { name: /snowfall/ })).toHaveCount(0);
    expect(await decoration.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' });
    await expect(decoration).toBeHidden();
    await expect(page.getByRole('button', { name: /snowfall/ })).toHaveCount(0);

    await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'none' });
    for (const route of ['/shared-taxi', '/gallery']) {
        const response = await page.goto(route);
        expect(response?.status()).toBe(200);
        await expect(decoration).toHaveCount(0);
        await expect(page.getByRole('button', { name: /snowfall/ })).toHaveCount(0);
    }
});
