import {test,expect} from '@playwright/test';
test('Shared Taxi welcome opens on arrival, closes and stays dismissed for the session',async({page},info)=>{
 await page.goto('/');const popup=page.getByRole('dialog',{name:'Share the ride. See more of Sri Lanka.'});await expect(popup).toBeVisible();await expect(popup.getByRole('button',{name:'Close Shared Taxi introduction'})).toBeFocused();
 expect(await popup.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await popup.locator('img').evaluate(async(img:HTMLImageElement)=>{await img.decode()});
 await page.screenshot({path:`docs/shared-taxi-welcome-${info.project.name}.png`});
 await popup.getByRole('button',{name:'Close Shared Taxi introduction'}).click();await expect(popup).not.toBeVisible();await page.reload();await expect(popup).not.toBeVisible();
 await page.evaluate(()=>sessionStorage.removeItem('mahimaps:shared-taxi-welcome'));await page.reload();await expect(popup).toBeVisible();await page.keyboard.press('Escape');await expect(popup).not.toBeVisible();
});
test('welcome request CTA opens the existing Shared Taxi request form',async({page})=>{
 await page.goto('/');const popup=page.getByRole('dialog');await expect(popup).toBeVisible();await popup.getByRole('link',{name:'Request a Shared Taxi'}).click();await expect(page).toHaveURL(/\/shared-taxi#request$/);await expect(popup).not.toBeVisible();await expect(page.getByLabel('Pickup town or city',{exact:true})).toBeVisible();
});
