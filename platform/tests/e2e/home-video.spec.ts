import {test,expect} from '@playwright/test';
test('hero video stops offscreen, resumes on return and preserves a manual pause',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('mahimaps:shared-taxi-welcome','dismissed'));
 await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('/');
 const video=page.locator('.home-arrival-video');
 await expect.poll(()=>video.evaluate(v=>(v as HTMLVideoElement).videoWidth)).toBe(1920);
 await expect.poll(()=>video.evaluate(v=>(v as HTMLVideoElement).paused)).toBe(false);
 await page.evaluate(()=>scrollTo({top:1500,behavior:'instant'}));
 await expect.poll(()=>video.evaluate(v=>(v as HTMLVideoElement).paused)).toBe(true);
 const stopped=await video.evaluate(v=>(v as HTMLVideoElement).currentTime);await page.waitForTimeout(300);
 expect(await video.evaluate(v=>(v as HTMLVideoElement).currentTime)).toBeCloseTo(stopped,1);
 await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
 await expect.poll(()=>video.evaluate(v=>(v as HTMLVideoElement).paused)).toBe(false);
 await page.getByRole('button',{name:'Pause hero video',exact:true}).click();
 await page.evaluate(()=>scrollTo({top:1500,behavior:'instant'}));await page.waitForTimeout(200);await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.waitForTimeout(300);
 expect(await video.evaluate(v=>(v as HTMLVideoElement).paused)).toBe(true);
 await page.getByRole('button',{name:'Play hero video',exact:true}).click();await expect.poll(()=>video.evaluate(v=>(v as HTMLVideoElement).paused)).toBe(false);
 await page.emulateMedia({reducedMotion:'reduce'});await expect.poll(()=>video.evaluate(v=>(v as HTMLVideoElement).paused)).toBe(true);
 await expect(page.locator('.quick-request form')).toBeVisible();
 expect(await page.locator('.home-arrival .quick-request').evaluate(el=>getComputedStyle(el).backdropFilter)).toBe('none');
 expect(await page.locator('body').evaluate(el=>el.scrollWidth<=innerWidth)).toBe(true);
});

test('the Home surf footage and its poster are not tinted, even on hover', async ({ page, isMobile }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: isMobile ? 390 : 1440, height: 900 });
    await page.goto('/');
    const scene = page.locator('.home-arrival-scene');
    const film = scene.locator('video');
    const poster = scene.locator('img');
    await poster.evaluate((image: HTMLImageElement) => image.decode());
    await expect(film).toHaveAttribute('poster', '/assets/images/home-hero-waves-shore.webp');
    await expect(film.locator('source')).toHaveAttribute('src', '/assets/videos/home-hero-waves-shore.mp4');

    const untreated = async () => scene.evaluate(el => {
        const filters = [el, el.querySelector('video')!, el.querySelector('img')!].map(node => {
            const style = getComputedStyle(node);
            return [style.filter, style.opacity];
        });
        return {
            filters,
            scrims: ['::before', '::after'].map(pseudo => getComputedStyle(el, pseudo).content),
        };
    });
    const expected = { filters: [['none', '1'], ['none', '1'], ['none', '1']], scrims: ['none', 'none'] };
    expect(await untreated()).toEqual(expected);
    if (!isMobile) {
        await scene.hover({ position: { x: 150, y: 75 } });
        expect(await untreated()).toEqual(expected);
    }

    await scene.getByRole('button', { name: 'Play hero video' }).click();
    await expect(scene.getByRole('button', { name: 'Pause hero video' })).toBeVisible();
    expect(await untreated()).toEqual(expected);
    const form = scene.getByRole('form', { name: 'Quick journey request' });
    expect(await form.evaluate(el => getComputedStyle(el).backdropFilter)).toContain('blur(10px)');
    await expect(form.getByRole('button', { name: 'Request a ride' })).toBeVisible();
});

test('icon-only playback preserves its name, tap target and keyboard operation', async ({ page, isMobile }) => {
    await page.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: isMobile ? 390 : 1440, height: 900 });
    await page.goto('/');

    const scene = page.locator('.home-arrival-scene');
    const player = scene.locator('video');
    const play = scene.getByRole('button', { name: 'Play hero video', exact: true });
    await expect(play).toHaveText('');
    const hit = (await play.boundingBox())!;
    expect(hit.width).toBeGreaterThanOrEqual(44);
    expect(hit.height).toBeGreaterThanOrEqual(44);
    const glyph = (await play.locator('.home-video-glyph').boundingBox())!;
    expect(glyph.width).toBeLessThan(hit.width);
    expect(glyph.height).toBeLessThan(hit.height);

    await play.focus();
    expect(await play.evaluate(el => [getComputedStyle(el).outlineStyle, getComputedStyle(el).outlineWidth]))
        .toEqual(['solid', '2px']);
    await page.keyboard.press('Enter');
    const pause = scene.getByRole('button', { name: 'Pause hero video', exact: true });
    await expect(pause).toBeFocused();
    await expect(pause).toHaveText('');
    await page.keyboard.press('Enter');
    await expect(play).toBeFocused();
    expect(await player.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
});
