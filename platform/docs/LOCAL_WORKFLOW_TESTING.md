# MahiMaps shared local customer-to-admin testing

This environment reuses the actual customer pages, forms and account components and the existing eight-category admin preview. They communicate through one local service and one persisted, isolated data store. No Supabase project, real OTP, CAPTCHA, SMTP, Twilio or other hosted service is used.

## Start and open

From the repository root:

```sh
npm run dev:local
```

- Customer website: **http://localhost:3000**
- Customer sign-in: **http://localhost:3000/login**
- Customer account: **http://localhost:3000/account**
- Admin preview: **http://localhost:3003** → **Enter Local Preview**

The customer server binds to both loopback addresses, `127.0.0.1` and `::1`, so browsers resolving localhost through either IP family reach the same testing environment. Admin binds to `127.0.0.1`. Neither binds to a public network interface. Startup checks both IP families for port conflicts. Use **localhost consistently** in a browser session: cookies belong to the hostname, so switching to `127.0.0.1` requires another local sign-in. The server checks loopback peers, exact Host/Origin and forwarded headers.

The command checks ports 3000 and 3003 before starting. If either is already occupied, stop the old customer/admin preview terminal with Ctrl+C, then run the command again. It never kills an unrelated process. Keep this terminal open while testing. Ctrl+C stops both applications and persists the local data.

The customer site has a compact **Local Testing Mode** indicator; the admin ribbon says **Shared Local Testing**. Ordinary `npm run dev`, `npm run dev:admin` and `npm run dev:admin:preview` commands retain their original behavior. Ordinary customer development still requires real account service configuration; it intentionally does not silently enable fake authentication.

If an already-open tab shows “Account services are awaiting configuration”, refresh it with **Cmd+Shift+R**, then sign in with a fresh simulated OTP at `/login`. This error can occur when a normal customer server and the isolated server run concurrently on different localhost IP families. The local launcher now checks IPv4 and IPv6 ports, serves the customer through both loopback families, and ordinary `npm run dev` checks the customer port before starting. It never switches ordinary development to simulated authentication automatically.

## Test accounts and simulated OTP

Seeded customer accounts:

| Account | Email | Scenario |
| --- | --- | --- |
| A | `customer-a@example.test` | Unawatuna → Udawalawe |
| B | `customer-b@example.test` | Mirissa → Udawalawe |
| C | `customer-c@example.test` | Matara → Udawalawe |

There is no shared/static password or permanent OTP. On `/login`, choose **Sign in**, enter the account email and select **Send simulated OTP**. The local screen displays a randomly generated six-digit code. Enter it and choose **Verify local code**. Each challenge expires after five minutes and allows at most five attempts. No external message is sent. **Register** creates another isolated customer; use fictional names and addresses only.

Use separate browser profiles or incognito contexts for A, B and C. Normal tabs in one browser profile share the same customer session. Local customer sessions use an HttpOnly, SameSite=Strict cookie and are distinct from the admin preview cookie. Sessions and OTP challenges are invalidated on restart/reset; account records persist until reset.

## Complete shared journey walkthrough

1. Sign in as Customer A. Open Shared Taxi, enter Unawatuna → Udawalawe and exact test hotel/drop-off addresses. Choose a date at least three days ahead, 08:00 pickup, one adult and declared luggage. Accept shared transportation and booking/privacy terms. Submit.
2. Repeat in separate customer sessions: B from Mirissa at 08:30, C from Matara at 09:00, with the same future travel date and Udawalawe destination.
3. Each successful submission stores a real local request with a unique `LOCAL-REQ-…` reference, creates a customer acknowledgement and an admin notification, updates dashboard counts, and appears in that customer’s account. Failed validation does not show success. Retrying the same request key is idempotent.
4. In the admin, open **Bookings → Ride Requests**. Review the new references. Admin lists refresh within five seconds; navigation/reload also reads the same store.
5. Open **Shared Trips → Build shared trip**, select the three requests, and assign **Preview Driver One** and **Sample touring van / DEMO-1**. Avoid the fixtures’ existing tomorrow-morning journeys by using the later date above.
6. Reorder stops to A pickup, B pickup, C pickup, A drop-off, B drop-off, C drop-off. Set departure 08:00, pickups 08:00/08:30/09:00, all three drop-offs 12:00, arrival 12:00, in Sri Lanka time. Save the planning trip.
7. In **Finance → Financial Reports**, record that trip’s driver charge, other costs and commission method/value using the existing form. Financial projections keep expected revenue, net collections, outstanding amounts, driver obligations, target commission, estimated margins and completed-trip realized margins separate. Fixed and percentage targets do not inflate revenue.
8. Create each customer’s quotation under **Bookings → Quotations**. Choose the original request, enter a positive LKR price, future expiry, inclusions and terms, then send. This writes the customer’s quotation and a simulated provider log.
9. Each customer opens **My Quotations** and accepts or rejects their own quotation. A rejection returns the request for admin review. A revised sent quote requires fresh acceptance. Draft/unsent quotations are not exposed to customers.
10. Once all active customers accept, confirm the trip in the admin. A customer account shows only its own booking, agreed price, pickup/drop-off and payment ledger; assigned driver/vehicle details become visible after confirmation.
11. Record simulated payments under Finance and driver payouts against the trip. Overpayment, excessive refunds and payouts beyond the recorded driver obligation are refused. Administrative operation keys prevent duplicate saved ledger records.
12. Start the trip. Open each booking and **Mark picked up**, then **Mark dropped off**. Complete the trip only after all active passengers have been dropped off. Customer accounts show the resulting statuses, own payments and history. Account screens refresh local data periodically and also refresh on navigation/reload.

Passenger, small/large luggage and child-seat capacity are checked along route segments. Pickup windows, shared consent, driver/vehicle verification and expiry, overlapping assignments, accepted quotations and lifecycle transitions are enforced by the local service. Confirmed arrangements must be reopened before editing. The existing production transactional database remains authoritative when real services are configured.

Private transfer requests use the actual Transfers form and the same customer-scoped store. Customer cancellations create a review request in the admin; approval remains an administrative action. Profile updates and local in-app notifications use the same account components as production.

## CMS, gallery and settings

Use **Website Content** in the admin to create/edit pages, tours, destinations and metadata. The shared customer preview starts with the same homepage, tours, destinations, gallery and FAQs as ordinary customer preview. Untouched Admin teaching samples remain visible in Admin, not on the customer pages. Published local edits override matching items or add to the baseline; draft/archived edits stay off the customer site. Unpublishing a local override reveals the original baseline, if any. Refresh or navigate to see changes. The testing indicator also has **Refresh test data**.

Upload images in Gallery, then edit the asset and check **Published**. Gallery and Media Library retain the same authoritative asset store. Uploaded image bytes and private documents remain local; only a published, non-archived website asset is accessible to an anonymous customer. Driver documents and payment evidence never use the public route. Images are served directly in Local Testing Mode so Next’s internal image optimizer cannot bypass the isolated upload handler; normal production image optimization is unchanged.

Homepage/contact/social/footer/SEO settings remain editable through the existing settings forms. These changes affect only the local data file, not the deployed website or production database. Public canonical routing, metadata rendering, structured data and sitemap logic are unchanged.

## Data location and reset

The shared store is **`platform/.local-testing/state.json`**. It contains the local tables and encoded uploaded test files, is written atomically with restricted file permissions, and is ignored by Git. Both applications read/write this same source. This is a file-backed local test database, not a second disconnected mock dataset and not a production database.

While the environment is running:

```sh
npm run reset:local
```

Alternatively choose **Reset sample data** in the admin ribbon and confirm. This restores fictional fixtures, removes uploaded local files and registered test accounts, and invalidates customer sessions. Sign in again with a newly generated code. Production data and credentials are never part of the reset.

## Security and production switch

Only the explicit guarded launcher selects local adapters. The customer’s `next.config.mjs` has a development-only config hook because this installed Next.js version does not forward custom-server `conf` options to the development router. Normal configuration returns unchanged; production/build phases reject an attempted local flag before importing the local adapter configuration. The hook also verifies the launcher path and explicit command argument. Hosted environment/CI flags are refused.

The launcher binds both surfaces to loopback, blocks cross-origin mutations and forwarded requests, denies environment/git files, disables provider/analytics imports, limits fetches to local application ports and applies a local-only CSP. A random per-process server bridge secret is compiled only into the isolated server build, never browser code. The shared data API applies server-side customer scope before requested filters and rejects arbitrary private tables. Cookie IDs and another customer’s record IDs do not grant access.

The isolated output directory is `apps/customer/.next-local-testing`, separate from both production outputs. No production request handler, Supabase authentication helper, RLS policy, MFA flow, Turnstile implementation, Twilio/SMTP setting, credential file or business migration was changed. Admin presentation/source files and customer design/page components are unchanged.

To return to real services:

1. Stop `dev:local` with Ctrl+C.
2. Run the existing `npm run dev` and `npm run dev:admin` commands.
3. Configure an authorized staging Supabase project and the existing providers using the existing setup documentation. Real invited admin accounts still require MFA and their existing role permissions.
4. Verify real CAPTCHA, OTP delivery, authentication, storage, RLS, realtime and SMTP/Twilio in staging before production deployment.
5. Never set `MAHIMAPS_LOCAL_TESTING` or its ephemeral launcher variables in hosted environments. The local data file is not a production migration/export.

Nothing is deployed by these commands.

## Limitations

- This is a single-process, file-backed development simulator with server-enforced isolation, not local Supabase Auth/PostgreSQL/Storage. Docker and the Supabase CLI were unavailable, so no new services or credentials were introduced.
- Simulated OTPs are intentionally displayed in the local UI and provider logs. This is not production-grade authentication and cannot run through production commands/builds.
- Verification covers local behavioral parity and the unchanged production SQL/RLS tests; it does not certify real Supabase Auth/Storage/Realtime, Twilio, SMTP, CAPTCHA or hosted delivery.
- Sign-in uses email-address test identities and simulated OTP challenges. The optional real contact-linking/provider-verification flow is not implemented by this adapter.
- Local fixture ledger actions use LKR. Production currency handling is unchanged. Keep all inputs fictional; do not import production personal data or credentials.
- This local database is intended for one development process; do not run concurrent writers against the file. Stopping the launcher preserves records but invalidates sessions and OTP challenges.

## Actual verification results — 12 December 2026

| Check executed | Actual result |
| --- | --- |
| `npm --prefix platform run lint` | Passed with no warnings |
| `npm --prefix platform run typecheck` | Passed for customer, production admin, standalone preview and local adapters |
| `npm --prefix platform test` | 98 tests passed across 6 files |
| `npm --prefix platform run test:db` | 57 assertions passed in disposable PostgreSQL; scratch cluster stopped |
| `npm --prefix platform run test:local:workflow` | 3 complete browser scenarios passed |
| `npm --prefix platform run test:e2e` | Existing full browser suite: 49 passed, 1 existing mobile case skipped |
| `npm --prefix platform run test:e2e -- local-customer-isolation.spec.ts` | 2 additional production-built-app isolation checks passed |
| `npm --prefix platform run test:admin:preview` | 12 standalone admin preview tests passed, desktop and mobile |
| `npm --prefix platform run build` | Both customer and admin production builds passed |
| Production output scan | 158 customer + 107 admin output files checked; no local OTP, customer session, mock store or bridge-adapter markers |
| Negative startup/config checks | Production NODE_ENV, staging APP_ENV, hosted VERCEL_ENV and CI startup refused; production-build local flag refused; ordinary production configuration contains no local webpack/dist/image changes |
| Protected file comparison | 223 original files checked: 222 unchanged; only customer `next.config.mjs` changed to add the guarded development-only hook |
| Persistence and reset | Data-file SHA-256 identical across process restart; actual `npm run reset:local` succeeded and clean fixtures restored |

The new browser scenarios exercised:

1. Three separately authenticated customer contexts: actual Shared Taxi forms → stored requests → admin notifications/table/KPIs → six ordered stops/driver/vehicle assignment → three quotations → individual customer acceptance → admin confirmation → customer bookings → recorded payments/payout → pickup/drop-off updates → completed trip/customer history. The test checks exact collected revenue, realized margin, remaining driver obligation and fixed commission target, rejects access to another customer’s quotation, verifies filtered queries cannot escape customer scope, and asserts no external browser HTTP requests occurred.
2. Actual local registration/OTP verification, profile update/reload, private transfer submission, quote rejection and revision/acceptance, cancellation request appearing in the admin, logout/login, anonymous denial, forbidden table denial, cross-origin/forwarded request denial, environment-file denial and customer-cookie/admin-session separation.
3. Actual CMS form publishing, public tour visibility and SEO metadata, unpublishing, gallery upload/publication and image decoding through the customer page, unpublished-file denial, and shared homepage settings.

Unit checks additionally cover persisted reconstruction, private-data denial, published-content scope, private/unpublished file isolation, driver verification, pickup windows, segment passenger/luggage capacity, exact commission/margin distinctions, locked-trip edits and ledger idempotency. Existing SQL tests cover production MFA/RLS, customer isolation, capacity/child seats, overlaps, finance precision, media policies, quotation visibility and lifecycle constraints. These are local/database tests, not hosted provider acceptance tests.

Initial runs exposed an installed-Next custom-server configuration incompatibility, an overly broad React import alias, and an internal image-optimizer route mismatch. The final implementation uses the guarded development config hook, narrow MahiMaps-only aliases, and direct local image serving. Test selectors were corrected to the actual human-readable statuses and dropdown structure, with waits for existing save/reload navigation. No security assertions were removed.

### Real browser screenshots


These captures come from actual local browser workflows, not static mockups. After verification the data was reset to clean fixtures for your own testing.

## Implementation files

- `scripts/local-testing.mjs`, `scripts/reset-local-testing.mjs`: guarded combined startup and shared-data reset.
- `dev/local-testing/service.mjs`: shared persisted data, simulated OTP/session handling, scoped customer APIs, lifecycle/capacity validation, local notification logs, public media policy and financial projections.
- `dev/local-testing/{server.ts,browser.ts,query.ts,auth-form.tsx,proxy.ts,analytics.tsx}`: development-only adapters behind the explicit launcher.
- `dev/local-testing/{next-config.mjs,layout-loader.cjs,indicator.tsx}`: guarded module selection and compact local indicator; production layouts stay unchanged.
- `dev/local-testing/{tsconfig.json,customer-tsconfig.json}`: isolated development type configuration.
- `scripts/admin-preview.mjs`, `dev/admin-preview/{store.mjs,main.tsx}`: extend the existing preview to share the same store, persist local data and refresh it; standalone behavior retained.
- `apps/customer/next.config.mjs`: the sole production-app source compatibility change, guarded to development and the explicit loopback launcher.
- Root/platform package scripts, generated-output ignores and the production bundle scan were extended without installing providers or dependencies.
- `tests/local-service.test.ts`, `tests/local-workflow/workflow.spec.ts`, `tests/e2e/local-customer-isolation.spec.ts`, `playwright.local-workflow.config.ts`: local workflow and isolation checks.

Customer/admin design components, production APIs/authentication helpers, core security and business services, SQL/RLS migrations, `.env` credentials and provider implementations remain unchanged. No production data was accessed and nothing was deployed.
