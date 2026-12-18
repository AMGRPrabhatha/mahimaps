import {test,expect} from '@playwright/test';
test('exploration and More pages show modern heroes with loaded photos and real actions',async({page},info)=>{
 test.setTimeout(120000);await page.emulateMedia({reducedMotion:'reduce'});await page.addInitScript(()=>sessionStorage.setItem('mahimaps:shared-taxi-welcome','dismissed'));
 for(const path of ['/tours','/destinations','/about','/vehicles','/gallery','/contact','/faq','/blog','/how-it-works']){
  await page.goto(path);const hero=page.locator('.explore-hero');await expect(hero).toBeVisible();await expect(page.locator('h1')).toHaveCount(1);await expect(hero.getByRole('heading',{level:1})).toBeVisible();const photo=hero.locator('.explore-hero-photo>img');await photo.evaluate(async(img:HTMLImageElement)=>{await img.decode()});expect(await photo.evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
  expect(await page.locator('body').evaluate(el=>el.scrollWidth<=innerWidth),path).toBe(true);await expect(hero.locator('a.button')).toHaveAttribute('href','#page-content');await hero.locator('a.button').click();await expect(page).toHaveURL(new RegExp(path+'#page-content$'));await expect(page.locator('#page-content')).toBeInViewport();
  await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`docs/liquid-glass/hero-${path.slice(1)}-${info.project.name}.png`});
 }
});
