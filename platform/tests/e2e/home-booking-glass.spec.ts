import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('The compact booking bar uses one quiet glass surface, with all four fields and the white action', async ({ page }) => {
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
                oneEdge: style.borderTopWidth === '1px' && style.borderTopColor === 'rgba(233, 244, 239, 0.24)'
                    && getComputedStyle(el, '::before').content === 'none'
                    && getComputedStyle(el, '::after').content === 'none',
                narrow: bar.width / frame.width < .76,
                actionFits: el.querySelector('button')!.getBoundingClientRect().width < 156,
                overshootsVideo: video.bottom > bar.top,
                filter: style.backdropFilter,
                fields: [...el.querySelectorAll('label')].every(field => {
                    const css = getComputedStyle(field);
                    return css.borderRightWidth === '0px' && css.backgroundColor === 'rgba(0, 0, 0, 0)'
                        && field.getBoundingClientRect().height >= 44;
                }),
            };
        });
        expect(measured.fit && measured.fields, String(width)).toBe(true);
        expect(measured.filter).toContain('blur(10px)');
        expect(measured.contained && measured.fieldsStartAligned, String(width)).toBe(true);
        expect(measured.opacity).toBe('rgba(17, 25, 23, 0.37)');
        expect(measured.oneEdge && measured.actionFits, String(width)).toBe(true);
        if (width === 1440) expect(measured.narrow).toBe(true);
        expect(measured.overshootsVideo).toBe(false);
        expect(await date.evaluate(el => getComputedStyle(el).colorScheme)).toBe('dark');
        expect(await travellers.evaluate(el => getComputedStyle(el).backgroundImage)).toContain("stroke='white'");
        expect(await action.evaluate(el => {
            const css = getComputedStyle(el);
            return [css.backgroundColor, css.color];
        })).toEqual(['rgb(255, 255, 255)', 'rgb(31, 41, 35)']);
        await expect(action.locator('svg')).toHaveCount(0);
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

test('The unsupported-blur fallback stays readable without the backdrop effect', async ({ page }) => {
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
    expect(fallback).toEqual([true, 'none', 'rgb(37, 45, 44)', 'rgb(255, 255, 255)']);
    await expect(form.getByRole('button', { name: 'Request a ride' })).toBeVisible();
});

test('phone date prompt is visible only when empty without replacing the native field', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto('/');
    const form = page.getByRole('form', { name: 'Quick journey request' });
    const date = form.getByRole('textbox', { name: 'Travel date', exact: true });
    const prompt = form.getByText('Select date', { exact: true });
    const icon = form.locator('.quick-date-indicator');

    await expect(date).toHaveAttribute('type', 'date');
    await expect(date).toHaveAttribute('required', '');
    await expect(date).toHaveValue('');
    await expect(prompt).toBeVisible();
    await expect(prompt).toHaveAttribute('aria-hidden', 'true');
    await expect(icon).toBeVisible();
    expect(await date.evaluate(input => {
        const target = input.parentElement!.querySelector('.quick-date-placeholder')!.getBoundingClientRect();
        const hit = document.elementFromPoint(target.x + 24, target.y + target.height / 2);
        return hit === input && parseFloat(getComputedStyle(input).fontSize) >= 16
            && document.documentElement.scrollWidth <= innerWidth;
    })).toBe(true);

    const minimum = await date.getAttribute('min');
    expect(minimum).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const dateAtOffset = (offset: number) => {
        const value = new Date(minimum + 'T00:00:00Z');
        value.setUTCDate(value.getUTCDate() + offset);
        return value.toISOString().slice(0, 10);
    };
    await date.fill(dateAtOffset(3));
    await date.blur();
    await expect(prompt).toBeHidden();
    await expect(date).toHaveValue(dateAtOffset(3));
    expect(await date.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(true);

    await date.fill(dateAtOffset(-1));
    await date.blur();
    await expect(prompt).toBeHidden();
    await expect(date).toHaveValue(dateAtOffset(-1));
    expect(await date.evaluate((el: HTMLInputElement) => el.validity.rangeUnderflow)).toBe(true);

    await date.fill('');
    await date.blur();
    await expect(prompt).toBeVisible();
    expect(await date.evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true);
});

test('desktop keeps the original native date display', async ({ page, isMobile }) => {
    test.skip(isMobile, 'The desktop style check uses a desktop browser.');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const form = page.getByRole('form', { name: 'Quick journey request' });
    const date = form.getByRole('textbox', { name: 'Travel date', exact: true });
    await expect(date).toHaveValue('');
    await expect(form.getByText('Select date', { exact: true })).toBeHidden();
    await expect(form.locator('.quick-date-indicator')).toBeHidden();
    expect(await date.evaluate(el => [getComputedStyle(el.parentElement!).display, getComputedStyle(el).color]))
        .toEqual(['contents', 'rgb(255, 255, 255)']);
});
