import { expect, test, type Page } from '@playwright/test';

const customer = process.env.MAHIMAPS_INTAKE_TEST_CUSTOMER || 'http://localhost:3000';
const admin = process.env.MAHIMAPS_INTAKE_TEST_ADMIN || 'http://localhost:3003';

async function ride(page: Page, privateRide: boolean) {
    await page.goto(customer + (privateRide ? '/private-transfers' : '/shared-taxi') + '#request');
    const form = page.locator('#request form');
    await form.getByLabel('Pickup town or city', { exact: true }).fill(privateRide ? 'Colombo' : 'Galle');
    await form.getByLabel('Pickup address / hotel name', { exact: true }).fill('Fictional station');
    await form.getByLabel('Destination town or city', { exact: true }).fill('Kandy');
    await form.getByLabel('Exact drop-off address', { exact: true }).fill('Fictional lodge');
    await form.getByLabel('Travel date', { exact: true }).fill(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    await form.getByLabel('Preferred pickup time · Sri Lanka time', { exact: true }).fill('10:15');
    if (!privateRide) await form.getByLabel('I agree to shared transportation').check();
    await form.getByLabel('I accept the').check();
    await form.getByRole('button', { name: privateRide ? 'Request a private transfer' : 'Request a Shared Taxi', exact: true }).click();
    const confirmation = page.getByRole('heading', { name: /Request received/ });
    await expect(confirmation).toBeVisible();
    const reference = (await confirmation.innerText()).match(/LOCAL-REQ-[A-Z0-9]+/)?.[0];
    if (!reference) throw new Error('Expected a synthetic stored request reference.');
    return reference;
}

test('the three intake forms store visible Admin records without provider traffic', async ({ browser }) => {
    const customerSession = await browser.newContext();
    const ops = await browser.newContext();
    const external: string[] = [];
    for (const context of [customerSession, ops]) context.on('request', request => {
        const url = new URL(request.url());
        if (/^https?:$/.test(url.protocol) && !['localhost', '127.0.0.1'].includes(url.hostname))
            external.push(url.hostname);
    });
    await customerSession.addInitScript(() => { sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'); });
    try {
        const page = await customerSession.newPage();
        await page.goto(customer + '/login');
        await page.waitForLoadState('load');
        await page.getByLabel('Email address', { exact: true }).fill('customer-a@example.test');
        await expect(async () => {
            const otp = page.getByTestId('local-otp');
            if (!(await otp.isVisible())) await page.getByRole('button', { name: 'Send simulated OTP', exact: true }).click();
            await expect(otp).toHaveText(/^\d{6}$/, { timeout: 2_000 });
        }).toPass({ timeout: 15_000 });
        await page.getByLabel('Verification code', { exact: true }).fill(await page.getByTestId('local-otp').innerText());
        await page.getByRole('button', { name: 'Verify local code', exact: true }).click();
        await expect(page).toHaveURL(customer + '/account');
        const shared = await ride(page, false);
        const transfer = await ride(page, true);

        await page.goto(customer + '/contact');
        const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Send enquiry', exact: true }) });
        const submit = form.getByRole('button', { name: 'Send enquiry', exact: true });
        await expect(submit).toBeEnabled({ timeout: 15_000 });
        await form.getByLabel('Your name', { exact: true }).fill('Fictional Guest');
        await form.getByLabel('Email address', { exact: true }).fill('contact-test@example.test');
        await form.getByLabel('Subject', { exact: true }).fill('Fictional contact test');
        await form.getByLabel('How can we help?', { exact: true }).fill('This is a local booking enquiry test.');
        const posting = page.waitForResponse(response => response.url().endsWith('/api/enquiries') && response.request().method() === 'POST');
        await submit.click();
        const response = await posting;
        expect(response.status()).toBe(201);
        expect(response.request().postDataJSON().idempotency_key).toMatch(/^[0-9a-f-]{36}$/i);
        const { reference } = await response.json();
        await expect(form.getByRole('status')).toContainText(reference);

        const operator = await ops.newPage();
        await operator.goto(admin);
        await operator.getByRole('button', { name: 'Enter Local Preview' }).click();
        await expect(operator.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible({ timeout: 15_000 });
        await operator.goto(admin + '/ride-requests');
        await expect(operator.getByText(shared, { exact: true })).toBeVisible();
        await expect(operator.getByText(transfer, { exact: true })).toBeVisible();
        await operator.goto(admin + '/contact-enquiries');
        // Contact Enquiries lists the subject, not the generated reference column.
        await expect(operator.getByText('Fictional contact test', { exact: true })).toBeVisible();
        const snapshot = await (await ops.request.get(admin + '/api/preview/state')).json();
        expect(snapshot.records['contact-enquiries']).toEqual(expect.arrayContaining([
            expect.objectContaining({ reference, subject: 'Fictional contact test' }),
        ]));
        expect(external).toEqual([]);
    } finally {
        await customerSession.close();
        await ops.close();
    }
});
