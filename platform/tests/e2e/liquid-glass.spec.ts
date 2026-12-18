import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.addInitScript(()=>sessionStorage.setItem('mahimaps:shared-taxi-welcome','dismissed'))});
test('unified warm glass navigation, hero carousel and real CTA destinations',async({page})=>{
 await page.goto('/');const nav=page.locator('header .glass-navbar');await expect(nav).toHaveCount(1);await expect(nav.getByRole('link',{name:'MahiMaps home'})).toBeVisible();const style=await nav.evaluate(el=>({radius:parseFloat(getComputedStyle(el).borderRadius),blur:getComputedStyle(el.closest('header')!).backdropFilter}));expect(style.radius).toBe(0);expect(style.blur).toContain('blur');
 await expect(page.locator('.home-arrival').getByRole('heading',{level:1})).toContainText('Share the Ride');await page.getByRole('button',{name:'Next hero slide',exact:true}).click();await expect(page.getByRole('button',{name:'Show slide 2',exact:true})).toHaveAttribute('aria-pressed','true');await page.locator('.hero-slide').nth(1).getByRole('link',{name:'Request a Transfer'}).click();await expect(page).toHaveURL(/\/private-transfers#request$/);await expect(page.getByLabel('Journey preference')).toHaveValue('private');
 await page.goto('/');await page.getByRole('button',{name:'Show slide 3',exact:true}).click();await page.locator('.hero-slide').nth(2).getByRole('link',{name:'Explore Tours'}).click();await expect(page).toHaveURL(/\/tours$/);
});
test('quick request preserves real journey fields without private URL parameters',async({page})=>{
 await page.goto('/');const form=page.locator('.quick-request form');await form.locator('[name=pickup]').fill('Unawatuna');await form.locator('[name=destination]').fill('Udawalawe');await form.locator('[name=date]').fill('2027-12-15');await form.locator('[name=passengers]').selectOption('3');await form.getByRole('button',{name:'Request a ride'}).click();await expect(page).toHaveURL(/\/shared-taxi#request$/);await expect(page.getByLabel('Pickup town or city',{exact:true})).toHaveValue('Unawatuna');await expect(page.getByLabel('Destination town or city',{exact:true})).toHaveValue('Udawalawe');await expect(page.getByLabel('Adults',{exact:true})).toHaveValue('3');await expect(page.getByLabel('Travel date',{exact:true})).toHaveValue('2027-12-15');expect(page.url()).not.toContain('Unawatuna');await expect(page.getByLabel('I agree to shared transportation',{exact:false})).not.toBeChecked();
});
test('tour filters and show-more control change visible published content',async({page})=>{
 await page.goto('/tours');const cards=page.locator('.travel-grid>.card');const before=await cards.count();const more=page.getByRole('button',{name:'Show more tours'});await expect(more).toBeVisible();await more.click();expect(await cards.count()).toBeGreaterThan(before);const pill=page.locator('.collection .filter-pills button').nth(1);await pill.click();await expect(pill).toHaveAttribute('aria-pressed','true');const label=await pill.innerText();for(const card of await cards.all())await expect(card.locator('.eyebrow')).toHaveText(label);await page.getByLabel('Find your next journey').fill('not-a-real-tour-12345');await expect(page.getByText('No published journeys match your search.')).toBeVisible();
});
test('gallery shows more images and supports next, previous and keyboard lightbox',async({page})=>{
 await page.goto('/gallery');const buttons=page.locator('.editorial-gallery figure>button');const initial=await buttons.count();await page.getByRole('button',{name:'Show more photographs'}).click();expect(await buttons.count()).toBeGreaterThan(initial);await buttons.first().click();const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();const title=await dialog.locator('h2').innerText();await dialog.getByRole('button',{name:'Next image',exact:true}).click();await expect(dialog.locator('h2')).not.toHaveText(title);await page.keyboard.press('ArrowLeft');await expect(dialog.locator('h2')).toHaveText(title);await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(buttons.first()).toBeFocused();
});
test('vehicle category filters retain request-based transfer actions',async({page})=>{
 await page.goto('/vehicles');const all=await page.locator('.vehicle-card').count();const filter=page.locator('.filter-pills button').nth(1);await filter.click();expect(await page.locator('.vehicle-card').count()).toBeLessThan(all);await page.getByRole('link',{name:'Request transfer',exact:true}).first().click();await expect(page.getByLabel('Journey preference')).toHaveValue('private');
});
test('all requested responsive widths retain readable layouts and connected pages',async({page},info)=>{
 test.setTimeout(150000);if(info.project.name==='mobile')test.skip();
 for(const width of [375,390,430,768,1024,1440,1920]){await page.setViewportSize({width,height:900});for(const path of ['/','/shared-taxi','/private-transfers','/tours','/destinations','/vehicles','/gallery','/about','/contact','/faq','/login']){await page.goto(path);expect(await page.locator('body').evaluate(el=>el.scrollWidth<=innerWidth),`${path} at ${width}px`).toBe(true);await expect(page.locator('h1')).toHaveCount(1);if(path==='/'&&width<1100)await expect(page.locator('.mobile-shared')).toBeVisible()}}
});
test('capture redesigned customer pages and reduced-motion behavior',async({page},info)=>{
 test.setTimeout(100000);await page.emulateMedia({reducedMotion:'reduce'});
 for(const [name,path]of [['home','/'],['shared-taxi','/shared-taxi'],['transfers','/private-transfers'],['tours','/tours'],['destinations','/destinations'],['vehicles','/vehicles'],['gallery','/gallery'],['about','/about'],['contact','/contact'],['faq','/faq'],['login','/login'],['account-setup','/account']]){await page.goto(path);await page.screenshot({path:`docs/liquid-glass/${name}-${info.project.name}.png`,fullPage:true});if(path==='/')await page.screenshot({path:`docs/liquid-glass/home-${info.project.name}-viewport.png`})}
 await page.goto('/');expect(await page.locator('.hero .button').first().evaluate(el=>getComputedStyle(el).transitionDuration)).toBe('0s');
});

test('hero auto advances, pauses and respects reduced motion with Galle photograph',async({page},info)=>{
 test.setTimeout(75000);await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('/');
 const selected=(n:number)=>page.getByRole('button',{name:'Show slide '+n,exact:true});
 await expect(page.getByRole('button',{name:'Pause hero slideshow'})).toBeVisible();
 await expect(page.locator('.hero-slide').nth(2).locator('img').first()).toHaveAttribute('alt','Galle Fort clock tower and historic ramparts in Sri Lanka');
 await page.locator('.hero-carousel').evaluate(el=>window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-110,behavior:'instant'}));await page.mouse.move(0,0);await page.waitForTimeout(6500);await expect(selected(2)).toHaveAttribute('aria-pressed','true');
 await page.waitForTimeout(6500);await expect(selected(3)).toHaveAttribute('aria-pressed','true');
 await page.waitForTimeout(6500);await expect(selected(1)).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'Pause hero slideshow'}).click();await page.mouse.move(0,0);const paused=await page.locator('.carousel-dots button[aria-pressed=true]').getAttribute('aria-label');await page.waitForTimeout(7000);await expect(page.locator('.carousel-dots button[aria-pressed=true]')).toHaveAttribute('aria-label',paused!);
 await page.getByRole('button',{name:'Play hero slideshow'}).click();await page.mouse.move(0,0);await page.locator('.hero-carousel').evaluate(el=>window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-110,behavior:'instant'}));await page.waitForTimeout(6500);await expect(page.locator('.carousel-dots button[aria-pressed=true]')).not.toHaveAttribute('aria-label',paused!);
 const resumed=await page.locator('.carousel-dots button[aria-pressed=true]').getAttribute('aria-label');await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(7000);await expect(page.locator('.carousel-dots button[aria-pressed=true]')).toHaveAttribute('aria-label',resumed!);
 await page.getByRole('button',{name:'Show slide 3',exact:true}).click();await page.screenshot({path:`docs/hero-galle-autoplay-${info.project.name}.png`});
});
