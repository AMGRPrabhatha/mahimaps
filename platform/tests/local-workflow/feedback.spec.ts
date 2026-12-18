import { expect, test, type Browser, type Page } from '@playwright/test';

// Synthetic mutations are permitted only in the detached 3300/3303 QA copy.
const customer = process.env.MAHIMAPS_FEEDBACK_CUSTOMER_ORIGIN || '';
const adminOrigin = process.env.MAHIMAPS_FEEDBACK_ADMIN_ORIGIN || '';
test.skip(customer !== 'http://localhost:3300' || adminOrigin !== 'http://localhost:3303', 'Requires disposable feedback QA preview on 3300/3303.');

const initial = 'The local team made our fictional coast journey easy to plan from the start.';
const second = 'The luggage information was very useful for our fictional group journey.';
const rejected = 'Our fictional journey feedback was ready for a new review by staff.';
const withdrawn = 'The traveller will withdraw this fictional review after it is published.';

async function browserContext(browser: Browser, width = 1440) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await context.addInitScript(() => sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'));
    await context.route('**/*', route => [customer, adminOrigin].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort());
    return context;
}
async function signIn(page: Page, suffix: string) {
    const client = page.context().request;
    const headers = { Origin: customer };
    const challenge = await client.post(customer + '/api/local-auth/challenge', {
        headers, data: { mode: 'login', contact: 'customer-' + suffix + '@example.test' },
    });
    expect(challenge.ok()).toBe(true);
    const { challenge_id, development_code } = await challenge.json();
    expect(development_code).toHaveLength(6);
    const verified = await client.post(customer + '/api/local-auth/verify', {
        headers, data: { challenge_id, code: development_code },
    });
    expect(verified.ok()).toBe(true);
    await page.goto(customer + '/account');
    await expect(page).toHaveURL(customer + '/account');
}
async function submit(page: Page, quote: string, alias?: string) {
    const form = page.getByRole('form', { name: 'Leave feedback' });
    await expect(form).toBeVisible();
    try { await expect(form).toHaveAttribute('data-interactive', 'true', { timeout: 3500 }); }
    catch {
        // Before any input, recover a detached development preview's cold-hydration race.
        await page.reload({ waitUntil: 'load' });
        await expect(form).toHaveAttribute('data-interactive', 'true', { timeout: 12000 });
    }
    if (alias) await form.getByRole('textbox', { name: /Public display name/ }).fill(alias);
    await form.getByRole('radio', { name: '4 stars', exact: true }).check();
    await form.getByRole('textbox', { name: 'Your feedback', exact: true }).fill(quote);
    const consent = form.getByRole('checkbox', { name: /I agree/ });
    await expect(consent).not.toBeChecked();
    await consent.check();
    await expect(form.getByRole('textbox', { name: 'Your feedback', exact: true })).toHaveValue(quote);
    await expect(form.getByRole('radio', { name: '4 stars', exact: true })).toBeChecked();
    const sending = page.waitForResponse(response => response.url().endsWith('/api/account/feedback') && response.request().method() === 'POST');
    await form.getByRole('button', { name: 'Submit for review' }).click();
    expect((await sending).status()).toBe(201);
    await expect(page.getByRole('region', { name: 'Feedback status' })).toContainText('Pending review');
}
async function decide(page: Page, quote: string, action: 'Approve' | 'Reject' | 'Unpublish') {
    await page.goto(adminOrigin + '/customer-feedback?status=' + (action === 'Unpublish' ? 'approved' : 'pending'));
    const row = page.locator('.feedback-admin-card').filter({ hasText: quote });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: action, exact: true }).click();
    await row.getByRole('button', { name: action === 'Approve' ? 'Approve and publish' : action + ' feedback', exact: true }).click();
    await expect(page.locator('.feedback-admin-queue').locator('.notice[role=status]')).toContainText(
        action === 'Approve' ? 'Feedback approved' : action === 'Reject' ? 'Feedback rejected' : 'Feedback unpublished'
    );
}

test('feedback runs through My Account, Admin moderation, About and data privacy', async ({ browser }) => {
    const a = await browserContext(browser), b = await browserContext(browser, 390), m = await browserContext(browser), anon = await browserContext(browser, 320);
    try {
        const first = await a.newPage(), other = await b.newPage(), admin = await m.newPage(), about = await anon.newPage();
        await about.goto(customer + '/account/feedback');
        await expect(about).toHaveURL(/\/login\?next=/);
        await admin.goto(adminOrigin);
        await admin.getByRole('button', { name: 'Enter Local Preview', exact: true }).click();
        await expect(admin.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
        // This port-pinned scratch suite starts with a known clean synthetic fixture.
        const reset = await m.request.post(adminOrigin + '/api/preview/reset', { headers: { Origin: adminOrigin }, data: {} });
        expect(reset.ok()).toBe(true);
        await admin.reload();
        await admin.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link', { name: 'Website Content', exact: true }).click();
        await admin.getByRole('navigation', { name: 'Website Content sections' }).getByRole('link', { name: 'Customer Feedback', exact: true }).click();
        await expect(admin.locator('.feedback-admin-queue')).toContainText('No feedback is waiting for review.');
        await signIn(first, 'a');
        await first.locator('.account-nav').getByRole('link', { name: 'Profile Settings', exact: true }).click();
        await first.locator('.account-shell > div').getByRole('link', { name: 'Leave feedback', exact: true }).click();
        await submit(first, initial);
        await about.goto(customer + '/about');
        const section = about.locator('#traveller-feedback');
        await expect(about.locator('main section').last()).toHaveAttribute('id', 'traveller-feedback');
        await expect(section).toContainText('No published feedback yet');
        await expect(section).not.toContainText(initial);
        await decide(admin, initial, 'Approve');
        await about.reload();
        await expect(section).toContainText(initial);
        await expect(section).toContainText('MahiMaps traveller');
        await expect(section).not.toContainText(/customer-a@example\.test|Test Customer A/);
        await first.reload();
        await expect(first.getByRole('region', { name: 'Feedback status' })).toContainText('Published');
        const response = await a.request.get(customer + '/api/account/export');
        expect(response.ok()).toBe(true);
        const exported = (await response.json()).feedback;
        expect(exported).toMatchObject({ comment: initial, status: 'approved' });
        expect(exported).not.toHaveProperty('customer_id');

        await signIn(other, 'b');
        await other.locator('.account-nav').getByRole('link', { name: 'Leave Feedback', exact: true }).click();
        await expect(other.getByRole('region', { name: 'Feedback status' })).toHaveCount(0);
        expect(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await submit(other, second, 'Second traveller');
        await decide(admin, second, 'Approve');
        await about.reload();
        await expect(section).toContainText(second);
        expect(await section.getByRole('list').evaluate(list => list.scrollWidth > list.clientWidth && document.documentElement.scrollWidth <= innerWidth)).toBe(true);

        await decide(admin, initial, 'Unpublish');
        await about.reload();
        await expect(section).not.toContainText(initial);
        await expect(section).toContainText(second);
        await first.reload();
        await expect(first.getByRole('region', { name: 'Feedback status' })).toContainText('Unpublished');
        await submit(first, rejected, 'First traveller');
        await decide(admin, rejected, 'Reject');
        await first.reload();
        await expect(first.getByRole('region', { name: 'Feedback status' })).toContainText('Not approved');
        await about.reload();
        await expect(section).not.toContainText(rejected);

        await submit(first, withdrawn);
        await decide(admin, withdrawn, 'Approve');
        await first.reload();
        await first.getByRole('button', { name: 'Withdraw feedback', exact: true }).click();
        await first.getByRole('button', { name: 'Confirm withdrawal', exact: true }).click();
        await expect(first.getByRole('region', { name: 'Feedback status' })).toContainText('Withdrawn');
        await about.reload();
        await expect(section).not.toContainText(withdrawn);

        await other.locator('.account-nav').getByRole('link', { name: 'Profile Settings', exact: true }).click();
        await other.getByText('Request account deletion', { exact: true }).click();
        await other.getByRole('button', { name: 'Request deletion review', exact: true }).click();
        await expect(other.getByText('Deletion review requested.', { exact: true })).toBeVisible();
        await about.reload();
        await expect(section).not.toContainText(second);
        await other.locator('.account-nav').getByRole('link', { name: 'Leave Feedback', exact: true }).click();
        await expect(other.getByRole('heading', { name: 'Account deletion review in progress' })).toBeVisible();
        await expect(other.getByRole('form', { name: 'Leave feedback' })).toHaveCount(0);
    } finally { await Promise.all([a.close(), b.close(), m.close(), anon.close()]); }
});
