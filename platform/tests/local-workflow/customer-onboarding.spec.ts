import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const customer = process.env.MAHIMAPS_ONBOARDING_TEST_CUSTOMER || 'http://localhost:3000';
const admin = process.env.MAHIMAPS_ONBOARDING_TEST_ADMIN || 'http://localhost:3003';

async function dismissWelcome(context: BrowserContext) {
    await context.addInitScript(() => { sessionStorage.setItem('mahimaps:shared-taxi-welcome', 'dismissed'); });
}

async function finishLocalOtp(page: Page, email: string, register: boolean) {
    if (register) {
        const tab = page.getByRole('button', { name: 'Register', exact: true });
        // Wait for the dev client to attach the tab's click handler before entering an email.
        await expect(async () => {
            await tab.click({ timeout: 2_500 });
            await expect(tab).toHaveAttribute('aria-pressed', 'true', { timeout: 1_500 });
        }).toPass({ timeout: 20_000 });
    }
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByRole('button', { name: register ? 'Create local account' : 'Send simulated OTP', exact: true }).click();
    const otp = page.getByTestId('local-otp');
    await expect(otp).toHaveText(/^\d{6}$/);
    await page.getByLabel('Verification code', { exact: true }).fill(await otp.innerText());
    await page.getByRole('button', { name: 'Verify local code', exact: true }).click();
}

async function setJourney(page: Page, pickup: string) {
    const form = page.locator('#request form');
    const future = new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10);
    await form.getByLabel('Pickup town or city', { exact: true }).fill(pickup);
    await form.getByLabel('Pickup address / hotel name', { exact: true }).fill('Fictional Hotel');
    await form.getByLabel('Destination town or city', { exact: true }).fill('Udawalawe');
    await form.getByLabel('Exact drop-off address', { exact: true }).fill('Fictional Lodge');
    await form.getByLabel('Travel date', { exact: true }).fill(future);
    await form.getByLabel('Preferred pickup time · Sri Lanka time', { exact: true }).fill('08:00');
    await form.getByLabel('I agree to shared transportation').check();
    await form.getByLabel('I accept the').check();
    return form;
}

test('a new email verified on a phone saves only the name and resumes the in-tab booking draft', async ({ browser }) => {
    const local = await browser.newContext({ viewport: { width: 320, height: 760 } });
    const ops = await browser.newContext();
    await dismissWelcome(local);
    try {
        const page = await local.newPage();
        await page.goto(customer + '/shared-taxi#request');
        const form = await setJourney(page, 'Galle');
        await form.getByRole('button', { name: 'Request a Shared Taxi', exact: true }).click();
        await expect(page).toHaveURL(/\/login\?next=/);
        const draftKey = await page.evaluate(() => JSON.parse(sessionStorage.getItem('mahimaps:request') || '{}').shared?.idempotency_key);
        expect(draftKey).toBeTruthy();

        const email = 'mobile-onboarding-' + Date.now() + '@example.test';
        await finishLocalOtp(page, email, true);
        await expect(page).toHaveURL(/\/account\/complete-profile\?next=/);
        await expect(page.getByRole('heading', { name: 'Add your full name' })).toBeVisible();
        await expect(page.getByLabel('Phone number', { exact: true })).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

        let writes = 0;
        page.on('request', req => { if (req.url().endsWith('/api/account/complete-profile') && req.method() === 'POST') writes++; });
        const name = page.getByLabel('Full name', { exact: true });
        await expect(page.getByRole('button', { name: 'Save and continue' })).toBeEnabled({ timeout: 15_000 });
        await name.fill('  ');
        await page.getByRole('button', { name: 'Save and continue' }).click();
        await expect(page.getByText('Enter your full name.')).toBeVisible();
        expect(writes).toBe(0);
        const invalid = await local.request.post(customer + '/api/account/complete-profile', {
            headers: { Origin: customer }, data: { full_name: '   ' },
        });
        expect(invalid.ok()).toBe(false);
        const before = await (await local.request.get(customer + '/api/account/export')).json();
        expect(before.profile.full_name).toBe('');

        await name.fill('  පරීක්ෂණ මගියා  ');
        await page.getByRole('button', { name: 'Save and continue' }).click();
        await expect(page).toHaveURL(customer + '/shared-taxi#request');
        await expect(page.getByText('Your journey details were restored.')).toBeVisible();
        await expect(form.getByLabel('Pickup town or city', { exact: true })).toHaveValue('Galle');
        expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('mahimaps:request') || '{}').shared?.idempotency_key)).toBe(draftKey);

        const after = await (await local.request.get(customer + '/api/account/export')).json();
        expect(after.profile.full_name).toBe('පරීක්ෂණ මගියා');
        expect(after.profile.email).toBe(email);
        expect(after.profile.phone).toBeNull();
        await form.getByRole('button', { name: 'Request a Shared Taxi', exact: true }).click();
        const confirmation = page.getByRole('heading', { name: /Request received/ });
        await expect(confirmation).toBeVisible();
        const ref = (await confirmation.innerText()).match(/LOCAL-REQ-[A-Z0-9]+/)?.[0];
        expect(ref).toBeTruthy();
        const operator = await ops.newPage();
        await operator.goto(admin);
        await operator.getByRole('button', { name: 'Enter Local Preview' }).click();
        await expect(operator.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible({ timeout: 15_000 });
        await operator.goto(admin + '/ride-requests');
        await expect(operator.getByText(ref!, { exact: true })).toBeVisible();
    } finally {
        await local.close();
        await ops.close();
    }
});

test('an already signed-in incomplete customer can get to setup from a direct booking without losing typed input', async ({ browser }) => {
    const local = await browser.newContext();
    await dismissWelcome(local);
    try {
        // Simulate an earlier successful local sign-in in this tab rather than entering via the new gate.
        const challenge = await (await local.request.post(customer + '/api/local-auth/challenge', {
            headers: { Origin: customer }, data: { mode: 'register', contact: 'earlier-session-' + Date.now() + '@example.test' },
        })).json();
        const signedIn = await local.request.post(customer + '/api/local-auth/verify', {
            headers: { Origin: customer }, data: { challenge_id: challenge.challenge_id, code: challenge.development_code },
        });
        expect(signedIn.ok()).toBe(true);
        const page = await local.newPage();
        await page.goto(customer + '/private-transfers#request');
        const pickup = page.getByLabel('Pickup town or city', { exact: true });
        await pickup.fill('Kandy');
        await page.getByRole('button', { name: 'Add your full name', exact: true }).click();
        await expect(page).toHaveURL(/\/account\/complete-profile\?next=/);
        await expect(page.getByRole('button', { name: 'Save and continue' })).toBeEnabled({ timeout: 15_000 });
        await page.getByLabel('Full name', { exact: true }).fill('Returning Rider');
        await page.getByRole('button', { name: 'Save and continue' }).click();
        await expect(page).toHaveURL(customer + '/private-transfers#request');
        await expect(pickup).toHaveValue('Kandy');
        await expect(page.getByRole('button', { name: 'Add your full name', exact: true })).toHaveCount(0);
    } finally {
        await local.close();
    }
});

test('a named returning customer skips the form and reaches their original account page', async ({ browser }) => {
    const local = await browser.newContext();
    try {
        const page = await local.newPage();
        await page.goto(customer + '/login?next=%2Faccount%2Frequests');
        await finishLocalOtp(page, 'customer-a@example.test', false);
        await expect(page).toHaveURL(customer + '/account/requests');
        await expect(page.getByRole('heading', { name: 'Add your full name' })).toHaveCount(0);
    } finally {
        await local.close();
    }
});
