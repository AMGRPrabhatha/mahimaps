# MahiMaps admin redesign — implementation and verification

The existing production admin and isolated local preview now share the light Manrope presentation system. This is a redesign of the existing admin, not a second admin product. Production data and authorization stay in server components and existing APIs; the loopback preview supplies fictional in-memory data to the same presentation components.

## Access

Open **http://127.0.0.1:3003** and choose **Enter Local Preview**. Start it from the repository root with `npm run dev:admin:preview` if it is not already running. No credentials are needed. Use the profile menu to exit, or the persistent compact ribbon to reset the sample data. Restarting the process clears edits and uploads. No production database, emails or SMS are used.

The real admin stays at `http://localhost:3001/login`, with its existing invited-account sign-in, MFA and authorization. It does not accept local preview sessions. Nothing was deployed.

## Module audit and category mapping

| Primary category | Original modules retained | Consolidation |
| --- | --- | --- |
| Dashboard | Dashboard | Business overview, contextual KPIs, quick actions, recent requests, operational cards, observed booking/payment trends and separate financial summaries |
| Bookings | Ride Requests, Quotations, Bookings, Private Trips | Context tabs and status views keep request → quotation → independent booking links; completed/cancelled bookings remain filterable |
| Shared Trips | Shared Trips | Draft/planning, upcoming, active, completed and cancelled views; existing multi-request, ordered pickup/drop-off builder |
| Drivers & Vehicles | Drivers, Vehicles | Provider and fleet tabs; verification/category filters; licence/insurance documents and assigned-trip history remain on record pages |
| Customers | Customers, Contact Enquiries | Account/contact details, customer-specific request/booking history and support enquiry statuses |
| Website Content | Website Pages, Tour Packages, Destinations, Services, Gallery, Media Library, Blog, Testimonials, FAQs, SEO Management | Visual CMS workspace, dedicated Hero Content entry to the existing settings, shared media grid and original editors |
| Finance | Payments, Driver Payouts, Financial Reports | Financial overview, transaction/payout tabs, existing cost/commission editor and reconciled reports |
| Settings | Website Settings, Admin Users, Audit Logs, Notification Delivery Logs, Notifications | Settings category cards, contact/social/community/homepage settings tabs, role controls, read-only integration/security workspaces; notifications also moved to the header popover |

All 28 original module URLs remain valid. Owner accounts see exactly eight main navigation items; other roles only see authorized categories/submodules. Desktop collapse, labelled icons, mobile drawer, keyboard focus containment and Escape closing are supported. Category highlighting follows deep-linked records.

## Duplication findings and safe corrections

- Seven CMS kinds share `content_entries`; these are legitimate kinds, not separate duplicate stores. Each kind keeps its filter.
- SEO Management intentionally reads the same content entries. Metadata edits use the original kind-specific editor and existing save API. No SEO table was created.
- Gallery and Media Library intentionally share `media_assets` and the existing upload/replacement/archive services. The redundant table below the preview image grid was removed. No storage bucket was added.
- Shared and private trips share `trips`, distinguished by kind. Direct record views now enforce the kind as well as list queries, avoiding wrong-category record rendering.
- Requests, quotations and bookings are linked lifecycle entities, not duplicate customer records. Related labels are derived from authoritative relations; customer history filters by customer ID.
- Upcoming trip tabs now filter future departures; draft tabs include planning stages rather than only literal `draft` records.
- Preview KPI field names were aligned with the production aggregate contract. Counters are derived from their own entities, rather than relabelling unrelated totals.
- No database records were deleted, no migration was added, and no external service was contacted to repair suspected duplicates.

## Visual system

Admin-only CSS tokens centralize the palette:

| Token | Value |
| --- | --- |
| Pink | `#F49AB7` |
| Peach | `#F7C6BC` |
| Champagne | `#F3DDB6` |
| Pink / peach surfaces | `#FCEEF3` / `#FBF0E8` |
| Background / secondary surface | `#F8F7F5` / `#FCFBFA` |
| Card | `#FFFFFF` |
| Text / muted text | `#292723` / `#746B68` |
| Border / accent | `#EAE2DF` / `#9B646E` |
| Primary gradient | `linear-gradient(110deg, #F49AB7 0%, #F7C6BC 48%, #F3DDB6 100%)` |

Warm frosted surfaces, thin reflective borders, controlled shadows and dark gradient text follow the supplied pink-peach references. Success, pending and destructive states retain semantic green, amber and red. Dense tables and editors use clean white surfaces. Typography remains Manrope. Customer styles were not changed.

## Functional presentation changes

- Module-specific request, quotation, booking, driver, vehicle, customer, payment, payout, trip, SEO, enquiry and delivery-log columns.
- Search/date/status/verification/category/media/method filters appear where relevant, with reset actions. Existing pagination and sorting remain available.
- Gallery uses image cards with category/publish status and links to the existing edit/replace/archive workflow.
- SEO has Overview, Page Metadata, Redirects, Sitemap and Search Console panels. Completeness/indexability filters and an illustrative snippet use original metadata. Canonical paths call the existing public `slugPath` helper. Open Graph and robots inputs remain in the content editor. Existing redirects, structured data, sitemap and verification settings are preserved.
- Notifications support recent items, unread counts, individual/all-read actions and a full-history link through the existing notification API.
- Primary save/create controls use the gradient; cancel controls are neutral. Existing validation and destructive confirmation behavior is retained.

## Changed source files

- `apps/admin/app/globals.css` — centralized admin tokens and responsive component system.
- `apps/admin/app/[[...module]]/page.tsx` — protected category routes, contextual presentation, bounded relation labels, media/SEO workspaces and customer history.
- `apps/admin/components/admin-navigation.ts` — eight-category mapping and canonical path adapter.
- `apps/admin/components/admin-presentation.tsx` — sidebar/header, contextual navigation, filters, tables and gallery grid.
- `apps/admin/components/admin-workspaces.tsx` — SEO, security and read-only integration workspaces.
- `apps/admin/components/dashboard.tsx` — authenticated, role-scoped dashboard data loading.
- `apps/admin/components/dashboard-view.tsx` — shared business overview, quick actions and charts.
- `apps/admin/components/editor.tsx` — settings sections and neutral cancel actions; existing save payloads retained.
- `dev/admin-preview/main.tsx`, `store.mjs`, `preview.css` — reuse redesigned presentation with isolated sample data and compact indicator.
- `tests/admin-navigation.test.ts`, `tests/preview-e2e/admin-preview.spec.ts` — category/permission/canonical checks and updated end-to-end coverage.
- `scripts/verify-admin-isolation.mjs` — production output scan for preview-authentication/mock-store markers.
- This report and screenshots under `docs/admin-redesign/`.

## Security boundary

The production route still performs configuration → authenticated user → AAL2 → active authorized admin → module role checks before querying data. APIs, auth routes, proxy, MFA, Supabase/RLS, migrations, SMTP/Twilio/Turnstile, private storage and environment credentials were not changed. Read-only status panels display booleans, never credential values. Existing API validation and auditing remain authoritative.

A SHA-256 comparison of 183 protected files was taken before implementation and verified after changes. It covers customer source/public files, core services/security, admin API/auth/proxy files, database migrations and credential files. No protected file changed.

The preview launcher/host guard and fake authentication remain outside the production dependency graph. The actual launcher was verified to refuse production, staging and hosted-preview environment flags. Production bundle scans check both applications for preview session, entry and mock-store markers. Browser tests verify that preview cookies never authorize the real admin API.

## Limitations

- Local actions are simulations against fictional memory-only records, not hosted integration acceptance tests. Live Supabase Auth/Storage/Realtime, MFA enrollment, Twilio, Turnstile and SMTP delivery require an explicitly configured staging project. No live messages were sent.
- Integration settings, Search Console configuration and deployment verification secrets are intentionally read-only; existing environment configuration remains authoritative.
- SEO workspace loads up to the latest 1,000 authorized content entries and paginates/filter/sorts them locally. A visible limit notice appears when reached; original content categories retain server pagination for older content.
- Performance charts cover the latest 500 authorized bookings/payments over six months and label the observed record window. Financial accounting uses existing exact SQL aggregate reports; chart samples are not substituted for accounting totals. Monetary currencies are never merged.
- RLS may withhold customer identity from finance-only users; those display fields remain empty rather than expanding production permissions.
- No drag-and-drop drawer editor or new public marketplace/driver account was introduced; existing validated editors and trip builder remain the functional workflows.

## Actual verification results

Executed locally on 11 December 2026:

| Check | Result |
| --- | --- |
| `npm --prefix platform run lint` | Passed, no warnings |
| `npm --prefix platform run typecheck` | Passed for customer, admin and preview TypeScript projects |
| `npm --prefix platform test` | 91 tests passed across 5 files |
| `npm --prefix platform run test:db` | 57 assertions passed against disposable local PostgreSQL; scratch cluster stopped |
| `npm --prefix platform run test:e2e` | 47 passed, 1 existing mobile case skipped |
| `npm --prefix platform run test:admin:preview` | Final run: 12 passed, desktop and mobile |
| `npm --prefix platform run build` | Both customer and admin production builds passed |
| `node scripts/verify-admin-isolation.mjs` from `platform/` | 158 customer + 107 admin production files scanned; no preview authentication/mock-store markers |
| Protected source/credential comparison | 183 files checked; 0 changed |
| Actual preview launcher negative startup checks | Production NODE_ENV, staging APP_ENV and hosted VERCEL_ENV=preview all refused with exit 1 |

The preview suite retains coverage for every original module and create/detail screen, sample request/driver persistence and reset, CMS/gallery saves, quotations and payments, six ordered multi-passenger stops, customer acceptance and trip lifecycle, anonymous denial, cross-origin and forwarded-request denial, environment-file denial, CSP egress restrictions, cookie flags and sign-out. New checks cover the exact eight-category structure, category cards, collapse/drawer/Escape navigation, notifications, SEO updates on original content entries, redirects and sitemap information. Dashboard and CMS workspace overflow checks ran at 390, 768, 1024, 1280, 1440 and 1920px; all original modules ran in both desktop and mobile projects.

Earlier test runs identified a closed-drawer selector and an asynchronous save/navigation race in the test harness. Tests were corrected to use visible profile/drawer controls and await the editor's existing save redirect; the final complete preview suite passed. Security expectations were retained.

### Actual browser captures

| Screen | Desktop | Mobile |
| --- | --- | --- |
| Dashboard | [Screenshot](admin-redesign/dashboard-desktop.png) | [Screenshot](admin-redesign/dashboard-mobile.png) |
| Website Content | [Screenshot](admin-redesign/website-content-desktop.png) | [Screenshot](admin-redesign/website-content-mobile.png) |
| Gallery | [Screenshot](admin-redesign/gallery-desktop.png) | [Screenshot](admin-redesign/gallery-mobile.png) |
| Finance | [Screenshot](admin-redesign/finance-desktop.png) | [Screenshot](admin-redesign/finance-mobile.png) |
| SEO Management | [Screenshot](admin-redesign/seo-management-desktop.png) | [Screenshot](admin-redesign/seo-management-mobile.png) |
| Settings | [Screenshot](admin-redesign/settings-desktop.png) | [Screenshot](admin-redesign/settings-mobile.png) |

These are real browser renders of the isolated sample workspace, not mockups or authenticated hosted screenshots. The rendered warm gradient matches the supplied pink/peach/champagne palette; visual desktop/mobile inspection confirmed the light sidebar, readable charcoal labels and clean operational surfaces. Security comparison details: [verification JSON](admin-redesign/security-verification.json).
