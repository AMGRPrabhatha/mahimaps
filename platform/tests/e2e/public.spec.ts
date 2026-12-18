import { test, expect } from '@playwright/test';
test.beforeEach(async({page})=>{await page.addInitScript(()=>sessionStorage.setItem('mahimaps:shared-taxi-welcome','dismissed'))});
test('all legacy pages and new service pages render', async ({ page }) => { for (const route of ['/', '/about', '/tours', '/vehicles', '/gallery', '/contact', '/shared-taxi', '/private-transfers', '/destinations', '/faq', '/how-it-works', '/blog', '/privacy-policy']) {
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    expect(await page.locator('body').evaluate(el => el.scrollWidth <= innerWidth), route + ' horizontal layout').toBe(true);
} });
test('shared request validates consent and saves a draft through auth boundary', async ({ page }) => { await page.goto('/shared-taxi'); await page.getByLabel('Pickup town or city', { exact: true }).fill('Unawatuna'); await page.getByLabel('Destination town or city', { exact: true }).fill('Udawalawe'); await page.getByLabel('Pickup address / hotel name').fill('Private Hotel'); await page.getByLabel('Exact drop-off address').fill('Private Destination'); await page.getByLabel('Travel date', { exact: true }).fill('2027-12-15'); await page.getByLabel('I accept the', { exact: false }).check(); await page.locator('form').getByRole('button', { name: 'Request a Shared Taxi' }).click(); await expect(page.getByText('Consent is required for shared transportation')).toBeVisible(); await page.getByLabel('I agree to shared transportation', { exact: false }).check(); await page.getByLabel('I accept the', { exact: false }).check(); await page.locator('form').getByRole('button', { name: 'Request a Shared Taxi' }).click(); await expect(page.locator('form [role=alert]')).toContainText('awaiting configuration'); const stored = await page.evaluate(() => sessionStorage.getItem('mahimaps:request')); expect(stored).toContain('Private Hotel'); expect(page.url()).not.toContain('Private'); await page.reload(); await expect(page.getByLabel('Pickup address / hotel name')).toHaveValue('Private Hotel'); });
test('gallery search and accessible image preview', async ({ page }) => { await page.goto('/gallery'); await page.getByLabel('Find a moment').fill('Sigiriya'); await page.getByRole('button', { name: 'View Sigiriya Rock Fortress' }).click(); await expect(page.getByRole('dialog')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); });
test('private routes and APIs fail closed without configuration', async ({ request }) => { const admin = await request.get('http://localhost:3001/'); expect(await admin.text()).toContain('Operations setup required'); const result = await request.post('/api/requests', { headers: { Origin: 'http://localhost:3000' }, data: {} }); expect(result.status()).toBe(422); const cross = await request.post('/api/requests', { headers: { Origin: 'https://untrusted.test' }, data: {} }); expect(cross.status()).toBe(403); });
test('SEO metadata, branding assets and private indexing', async ({ page, request }) => { await page.goto('/'); const ld = await page.locator('script[type="application/ld+json"]').allTextContents(); expect(JSON.parse(ld[0])[0].name).toBe('MahiMaps'); for (const route of ['/favicon.ico', '/icon.png', '/apple-icon.png', '/manifest.webmanifest', '/robots.txt', '/sitemap.xml'])
    expect((await request.get(route)).status(), route).toBe(200); await page.goto('/login'); await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/); });
test("capture public design", async ({ page }, info) => { await page.goto("/"); await expect(page.locator("h1")).toContainText("Share the Ride"); await page.waitForLoadState("networkidle"); await page.screenshot({ path: `docs/home-${info.project.name}.png`, fullPage: true }); await page.evaluate(()=>scrollTo({top:0,behavior:'instant'})); await page.screenshot({ path: `docs/home-${info.project.name}-viewport.png` }); await page.goto("/shared-taxi"); await page.screenshot({ path: `docs/shared-taxi-${info.project.name}.png`, fullPage: true }); });
test('record local browser performance measurements', async ({ page }, info) => { await page.addInitScript(() => { const values = { lcp: null as number | null, cls: 0 }; (window as unknown as {
    labMetrics: typeof values;
}).labMetrics = values; new PerformanceObserver(list => { for (const entry of list.getEntries())
    values.lcp = entry.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver(list => { for (const entry of list.getEntries())
    if (!(entry as PerformanceEntry & {
        hadRecentInput: boolean;
    }).hadRecentInput)
        values.cls += (entry as PerformanceEntry & {
            value: number;
        }).value; }).observe({ type: 'layout-shift', buffered: true }); }); await page.goto('/'); await page.waitForLoadState('networkidle'); const measurements = await page.evaluate(() => ({ ...(window as unknown as {
        labMetrics: {
            lcp: number | null;
            cls: number;
        };
    }).labMetrics, navigationDuration: performance.getEntriesByType('navigation')[0]?.duration, environment: 'Local Chromium, no CPU/network throttling, not field Core Web Vitals', inp: null })); await info.attach('lab-performance', { body: JSON.stringify(measurements, null, 2), contentType: 'application/json' }); const fs = await import('node:fs/promises'); await fs.writeFile(`docs/performance-${info.project.name}.json`, JSON.stringify(measurements, null, 2)); expect(measurements.lcp).not.toBeNull(); });
test('Shared Taxi is visible in navigation, homepage promotion and footer',async({page},info)=>{
 await page.goto('/');
 const mainNav=page.getByRole('navigation',{name:'Main navigation',exact:true});
 if(info.project.name==='mobile'){
  await page.getByRole('button',{name:'Open navigation',exact:true}).click();
  const mobile=page.getByRole('navigation',{name:'Mobile navigation',exact:true});
  await expect(mobile.getByRole('link',{name:'Shared Taxi',exact:true})).toBeVisible();
  await mobile.getByRole('link',{name:'Shared Taxi',exact:true}).click();
 }else{
  await expect(mainNav.getByRole('link',{name:'Shared Taxi',exact:true})).toBeVisible();
  await mainNav.getByRole('link',{name:'Shared Taxi',exact:true}).click();
 }
 await expect(page).toHaveURL(/\/shared-taxi$/);
 await expect(page.locator('h1')).toContainText('Travel Together.');
 await page.goto('/');
 await expect(page.locator('.hero').getByRole('link',{name:'Request a Shared Taxi',exact:true})).toBeVisible();
 const intro=page.locator('#shared-taxi-intro');
 await expect(intro.getByRole('heading',{name:/Shared Taxi/,level:2})).toBeVisible();
 await expect(intro.getByRole('link',{name:'Get to know Shared Taxi'})).toHaveAttribute('href','/shared-taxi');
 await expect(page.locator('footer').getByRole('link',{name:'Shared Taxi',exact:true})).toHaveAttribute('href','/shared-taxi');
 await page.locator('.hero').getByRole('link',{name:'Request a Shared Taxi',exact:true}).click();
 await expect(page).toHaveURL(/\/shared-taxi#request$/);
 await expect(page.getByLabel('Pickup town or city',{exact:true})).toBeVisible();
 await expect(page.locator('meta[name=description]')).toHaveAttribute('content',/shared taxi/i);
 await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href',/\/shared-taxi$/);
 await expect(page.locator('a[href*="driver-register"],a[href*="driver-login"],a[href*="available-rides"]')).toHaveCount(0);
 await page.screenshot({path:`docs/shared-taxi-visible-${info.project.name}.png`,fullPage:true});
});
