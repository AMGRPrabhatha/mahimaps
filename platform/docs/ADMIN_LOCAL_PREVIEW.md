# Isolated MahiMaps Admin local preview

Open **http://127.0.0.1:3003** and select **Enter Local Preview**. No email, password, OTP, Supabase, Turnstile or Twilio credentials are needed for this separate development preview.

From the existing repository root:

~~~sh
npm run dev:admin:preview
~~~

The preview is already running when delivered. Do not start a second copy on the same port. When running it in your own terminal, Ctrl+C stops it. Restarting or choosing **Reset sample data** restores the fictional fixtures; edits and uploaded files are kept only in that process's memory. Browser tabs using the same local server share the sample store. **Exit preview** invalidates the temporary local session.

The normal administrator application remains at **http://localhost:3001/login** and still requires its actual Supabase administrator invitation, authentication, CAPTCHA and MFA configuration. Local preview does not enable normal admin login.

## What is available

Every module in the existing admin navigation is included, with the existing admin shell, tables, dashboard presentation and reusable forms. You can:

- Inspect sample requests, customers, shared/private trips, ordered stops, bookings, notifications, delivery logs, audit records and financial reports.
- Create sample requests and drivers, edit vehicles, upload private sample documents, build trips, reorder stops and simulate quotation acceptance, confirmation, start and completion.
- Create quotations and record sample payments, refunds and payouts. Delivery actions are simulated; no external notifications are sent.
- Edit CMS pages, tours, destinations, services, blog, testimonials and FAQs, reorder homepage sections, edit sample settings and redirects.
- Upload local gallery images, inspect thumbnails, edit/publish sample records and test supported replacement/archive controls.
- Search/filter tables, use dashboard date filters, open record details and export local CSV files.

All records with DEMO references and example.invalid email addresses are fictional. Existing public photographs are served directly from local files; customer website content and its CMS are never written by this preview.

## Isolation and authentication

- A dedicated Vite development launcher binds only to **127.0.0.1:3003**. It is outside both Next.js applications and is not an admin production route, mode switch, authentication override or fallback.
- Entry creates a random, memory-backed, eight-hour local session using an HttpOnly, SameSite=Strict cookie. No administrator password, production key or role-grant endpoint is introduced.
- Requests enforce loopback peer addresses, an exact local Host and same-origin mutations; forwarded and cross-site requests are refused.
- Startup requires the explicit local-preview command. Non-development NODE_ENV values, production/build/deploy lifecycle commands and known hosting/CI/staging/preview environment indicators are rejected.
- Vite environment-file loading is disabled. Browser environment replacements contain no real credentials. Live server, authentication, Supabase and delivery modules are blocked from the preview module graph; realtime client access is replaced only inside this standalone preview with an unavailable local stub.
- The preview API stores sample records and files in memory. It contains no live database client or notification adapter. Browser CSP restricts connections, images and forms to the preview origin, with local blob/data image support.
- Uploads validate supported types/limits; images are processed locally and sample PDFs download as attachments. No live scanner or external storage is contacted.
- Neither normal admin cookies nor local-preview cookies replace Supabase sessions, MFA or RLS in production. The real admin APIs continue to reject unauthenticated requests.

Do not tunnel, reverse-proxy or deploy this development server. Real authentication, RLS, Storage, Realtime and notification delivery must still be tested separately against an explicitly configured staging project before launch.

## Implementation

- Launcher: platform/scripts/admin-preview.mjs
- Local runtime boundary: platform/dev/admin-preview/guard.mjs
- Temporary data/actions: platform/dev/admin-preview/store.mjs
- Preview composition: platform/dev/admin-preview/main.tsx, link.tsx, no-live-client.ts, preview.css and index.html
- Shared pure admin presentation extracted into admin-presentation.tsx, dashboard-view.tsx and record-view.tsx; normal authenticated routes keep the original security checks and data fetching.
- The existing admin relationship selects received explicit accessible labels. No customer-facing source, production integration code, migrations, credentials or email templates were changed.

## Validation commands

~~~sh
npm --prefix platform run lint
npm --prefix platform run typecheck
npm --prefix platform test
npm --prefix platform run test:admin:preview
npm --prefix platform run test:e2e -- --grep 'local preview cookies|private routes and APIs|tour CMS editor|homepage controls|gallery previews|trip builder'
npm --prefix platform run test:db
npm --prefix platform run build
~~~

Preview browser artifacts use their own output folder so they cannot overwrite normal regression traces. Desktop/mobile screenshots are in platform/docs/admin-local-preview/.

The isolated adapters are UI/workflow simulations, not a substitute for actual Supabase transactions, RLS execution, MFA or provider delivery. Unsupported operations return an explicit error; they never fall through to a live API.

## Recorded verification

- Lint and TypeScript checks: passed for customer, admin and preview.
- Unit tests: 88 passed, including runtime/hosting guards and isolated-store cases.
- Local preview browser tests: 10 passed across desktop/mobile, covering every navigation module and new forms, sample persistence/reset, CMS/gallery/quotes/payments, local authentication and origin checks, and the complete shared-trip lifecycle.
- Normal-admin component/security browser regression: 12 passed, including rejection of preview cookies by the real admin and preservation of protected APIs.
- Scratch PostgreSQL tests: 57 passed, including RLS, AAL2 requirements, customer isolation, financial permissions and shared-trip constraints.
- Customer/admin production builds: both passed. Production admin JS/JSON/HTML bundles contained zero local-preview implementation markers.
- Actual launcher attempts with NODE_ENV=production, VERCEL_ENV=preview and APP_ENV=staging were refused before startup.
- Hash comparison: 183 protected customer, integration, authentication, migration and environment/configuration files were unchanged. Credentials and secret values were never printed.
- The all-module browser sweep detected zero requests to any other HTTP origin after same-origin image routing was configured.
- Sample store reset after tests. No production deployment, provider/account creation, real deliveries or real customer operations occurred.

Initial test failures identified and resolved a missing preview snapshot collection, an invalid image test fixture, unlabelled existing relationship selects, same-origin image routing, and conflicting browser artifact output folders. Final suites passed after these corrections.

These results do not claim live Supabase Auth/Storage/Realtime or actual SMTP/Twilio delivery was tested; those still need configured staging credentials.

## Redesigned admin workspace

The preview and real admin now share the same pink-peach-champagne presentation, eight primary categories, contextual tables, CMS cards, SEO workspace and responsive navigation. See [the redesign report](ADMIN_REDESIGN.md) for the full original-module mapping, actual test results, screenshots, security verification and limitations.

## Complete customer-to-admin local workflows

For connected customer/admin testing, use **`npm run dev:local`**, not two separate ordinary dev/preview commands. This starts the real customer UI on port 3000 and the existing admin preview on port 3003 with one persisted, isolated local data source. See [the complete local workflow guide](LOCAL_WORKFLOW_TESTING.md) for simulated OTP accounts, shared-trip walkthrough, CMS synchronization, reset instructions, actual verification results and screenshots. The original standalone preview command retains its separate UI-review behavior.
