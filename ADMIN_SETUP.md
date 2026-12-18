# Administrator setup and operations

Admin accounts are invitation-only. Roles: owner, operations, support, content, finance. All require TOTP AAL2. Role checks are enforced by server and PostgreSQL independently of the sidebar.

## First owner (one-time privileged setup)

1. Apply migrations to the intended staging project.
2. Supabase Dashboard → Authentication → Users → Invite user: enter the owner's verified business email. Configure the Invite template in SUPABASE_SETUP to point to the admin `/auth/confirm` route. Do not publish a self-service role-grant endpoint.
3. Copy that user's UUID from the Auth dashboard. In the project's privileged SQL Editor, replace the UUID placeholder and execute once:

```sql
insert into public.admin_profiles(id,role,active)
values ('VERIFIED_OWNER_AUTH_USER_UUID'::uuid,'owner',true);
```

If an existing record is present, inspect it before making an explicit role change; do not create a second identity for the same owner. `profiles` is created by the Auth trigger.
4. Accept the invitation, sign in at the admin origin, enroll an authenticator in `/mfa`, and enter its real code. Unauthenticated/AAL1 requests must stay blocked. There is no development MFA bypass.
5. The owner can invite other administrators in Admin Users, select roles and disable access. Invitations need working Auth SMTP. Removing/disabling your own owner access is rejected. Keep a separately controlled recovery owner and a documented recovery procedure.

## Operating a shared trip

Review independent requests → choose compatible date/time/locations → create Shared Trip → select requests → assign verified driver/vehicle → order each pickup before its drop-off → enter Colombo-local stop/departure/arrival times → save planning trip. The UI reviews windows/luggage/load and server SQL validates every segment, document expiry and schedule conflicts.

Set internal costs in Finance, then create each customer's quotation in major currency units. Save as draft for internal preview or send immediately. A sent quote is customer-specific. Acceptance creates/updates its own booking; the administrator separately confirms the whole trip after all active bookings accept. Generate a sanitized community message for manual copying only. Print the private driver manifest only after confirmation and share it privately with the assigned driver; cancellation excludes that passenger from the manifest.

If one customer cancels, approve only their booking and review the flag. Remaining passengers remain independent. To change confirmed, unstarted arrangements, use **Reopen for customer approval**, give a reason, revise the trip and send fresh quotations; old snapshots/payments/history remain. Do not start a trip while it needs review. Whole-trip cancellation is a separate confirmed action. Record refunds separately; cancelling a booking never fabricates a refund.

Use Payments/Payouts for actual cash/bank movements and private evidence. Financial reports keep currencies separate and distinguish accepted revenue, collections, outstanding amounts, costs and realized/estimated margin. Customer prices determine actual revenue; fixed/percentage commissions are targets, not automatic customer pricing.

CMS/media instructions: CONTENT_MANAGEMENT.md. Outbox failure/retry and logs are owner-only. Owner approves legal publication and retention requests after business review.

## Local login configuration diagnosis

The admin Next.js app reads its environment from `platform/apps/admin/.env.local`; a root legacy `.env` with SMTP values alone does not configure Supabase or Turnstile. In development, the login page lists missing sign-in setting names without revealing values. Reuse the existing project URL, publishable key and Turnstile site key. The backend also needs the matching server-side service configuration documented in `.env.example`; do not generate replacement keys or change existing SMTP providers/templates to fix this screen.

If real staging configuration is unavailable, component-contract and scratch PostgreSQL tests can verify selected forms and database rules, but they do not establish a working Supabase login, live media storage, realtime delivery or email/SMS delivery. A separate isolated preview, if requested, must be clearly labelled and must not bypass production authentication or MFA.

Latest local diagnostic checks: 8 desktop/mobile admin form-contract cases and 57 scratch PostgreSQL assertions passed. Lint and customer/admin TypeScript checks passed. Actual administrator sign-in remains pending the existing service configuration and an invited administrator account.

## Isolated local preview (no live credentials required)

Run **npm run dev:admin:preview** from the repository root, open **http://127.0.0.1:3003**, then click **Enter Local Preview**. This separate loopback-only development server reuses the actual admin components with fictional in-memory data. It does not log you into the real admin or change production authentication. See [the complete preview guide](platform/docs/ADMIN_LOCAL_PREVIEW.md) for isolation, supported simulations, reset behavior and validation.
