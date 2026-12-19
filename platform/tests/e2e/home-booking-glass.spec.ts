import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('The Home booking bar floats over the footage while date, dropdown and keyboard focus remain clear', async ({ page }) => {
    await page.goto('/');
    const form = page.getByRole('form', { name: 'Quick journey request' });
    const action = form.getByRole('button', { name: 'Request a ride' });
    await expect(form.locator('label')).toHaveCount(4);
    await expect(form.getByPlaceholder('Pickup town')).toBeVisible();
    const date = form.locator('input[type=date]');
    const travellers = form.getByLabel('Travellers');
    for (const width of [320, 390, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const measured = await form.evaluate(el => {
            const hero = el.closest('section')!.querySelector('.home-arrival-scene')!;
            const video = hero.querySelector('button')!.getBoundingClientRect();
            const frame = hero.getBoundingClientRect();
            const bar = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return {
                fit: document.documentElement.scrollWidth <= innerWidth + 1,
                contained: bar.top > frame.top && bar.bottom < frame.bottom && bar.left > frame.left && bar.right < frame.right,
                fieldsStartAligned: getComputedStyle(el.querySelector('label')!).textAlign === 'start',
                opacity: style.backgroundColor,
                overshootsVideo: video.bottom > bar.top,
                filter: style.backdropFilter,
                fields: [...el.querySelectorAll('label')].every(field => {
                    const css = getComputedStyle(field);
                    return css.borderRightWidth === '0px' && field.getBoundingClientRect().height >= 44;
                }),
            };
        });
        expect(measured.fit && measured.fields, String(width)).toBe(true);
        expect(measured.filter).toContain('blur(14px)');
        expect(measured.contained && measured.fieldsStartAligned, String(width)).toBe(true);
        expect(measured.opacity).toBe('rgba(16, 39, 52, 0.16)');
        expect(measured.overshootsVideo).toBe(false);
        expect(await date.evaluate(el => getComputedStyle(el).colorScheme)).toBe('dark');
        expect(await travellers.evaluate(el => getComputedStyle(el).backgroundImage)).toContain("stroke='white'");
        expect(await action.evaluate(el => {
            const css = getComputedStyle(el);
            return [css.backgroundColor, css.color];
        })).toEqual(['rgb(212, 236, 49)', 'rgb(30, 49, 39)']);
        if (width <= 390) {
            expect(await date.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
            expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        }
    }
    await form.getByPlaceholder('Pickup town').focus();
    await expect(form.getByPlaceholder('Pickup town')).toBeFocused();
    expect(await form.getByPlaceholder('Pickup town').evaluate(el => {
        const css = getComputedStyle(el.closest('label')!);
        return [css.outlineStyle, css.outlineWidth, css.outlineColor];
    })).toEqual(['solid', '2px', 'rgb(255, 255, 255)']);
});

test('The unsupported-blur fallback remains opaque with white text and a lime action', async ({ page }) => {
    await page.goto('/');
    const form = page.getByRole('form', { name: 'Quick journey request' });
    const fallback = await form.evaluate(el => {
        let removed = false;
        for (const sheet of document.styleSheets) {
            for (const group of sheet.cssRules) {
                if (!(group instanceof CSSSupportsRule) || !group.conditionText.includes('backdrop-filter')) continue;
                for (let i = group.cssRules.length - 1; i >= 0; i--) {
                    const rule = group.cssRules[i];
                    if (rule instanceof CSSStyleRule && el.matches(rule.selectorText)
                        && rule.style.getPropertyValue('backdrop-filter')) {
                        group.deleteRule(i);
                        removed = true;
                    }
                }
            }
        }
        const style = getComputedStyle(el);
        return [removed, style.backdropFilter, style.backgroundColor, getComputedStyle(el.querySelector('input')!).color];
    });
    expect(fallback).toEqual([true, 'none', 'rgb(37, 54, 64)', 'rgb(255, 255, 255)']);
    await expect(form.getByRole('button', { name: 'Request a ride' })).toBeVisible();
});
