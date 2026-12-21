import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
});

test('Home flakes drift once for under five seconds without covering the interactive controls', async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: isMobile ? 320 : 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const snow = page.locator('.home-arrival-scene [data-home-snow]');
    await expect(snow).toHaveAttribute('aria-hidden', 'true');

    const run = await snow.evaluate(layer => {
        const tracks = layer.getAnimations({ subtree: true });
        const horizon = Math.max(...tracks.map(track => track.effect!.getComputedTiming().endTime));
        return {
            count: tracks.length,
            once: tracks.every(track => track.effect!.getTiming().iterations === 1),
            horizon, pointerEvents: getComputedStyle(layer).pointerEvents,
            fit: document.documentElement.scrollWidth <= innerWidth,
        };
    });
    expect(run).toMatchObject({ count: isMobile ? 16 : 28, once: true, pointerEvents: 'none', fit: true });
    expect(run.horizon).toBeLessThan(5000);

    const flight = await snow.evaluate(async layer => {
        const visibleFlake = layer.children[1] as HTMLElement;
        const track = visibleFlake.getAnimations()[0];
        await track.ready;
        const first = new DOMMatrix(getComputedStyle(visibleFlake).transform).m42;
        await new Promise(resolve => setTimeout(resolve, 320));
        const next = new DOMMatrix(getComputedStyle(visibleFlake).transform).m42;
        return [first, next];
    });
    expect(flight[1]).toBeGreaterThan(flight[0]);

    const form = page.getByRole('form', { name: 'Quick journey request' });
    const pickup = form.getByPlaceholder('Pickup town');
    if (isMobile) await pickup.tap(); else await pickup.click();
    await expect(pickup).toBeFocused();

    await expect.poll(() => snow.evaluate(async layer => {
        const tracks = layer.getAnimations({ subtree: true });
        await Promise.all(tracks.map(track => track.finished));
        return tracks.every(track => track.playState === 'finished') &&
            [...layer.children].every(flake => Number(getComputedStyle(flake).opacity) === 0);
    })).toBe(true);
});

test('snow is suppressed by Reduce Motion and is absent from non-Home routes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const decoration = page.locator('[data-home-snow]');
    await expect(decoration).toHaveCount(1);
    await expect(decoration).toBeHidden();
    expect(await decoration.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const route of ['/shared-taxi', '/gallery']) {
        const response = await page.goto(route);
        expect(response?.status()).toBe(200);
        await expect(decoration).toHaveCount(0);
    }
});
