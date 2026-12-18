# Deployment and rollback

This source candidate retires the old root Vite and Express app. It does not move the current production deployment or DNS. Keep the existing Ready deployment for traffic rollback and complete staging acceptance before requesting cutover approval.

## Vercel projects

Use two projects from the repository. Keep the shared core dependency available; do not export only an app subdirectory without its workspace package.

| Setting | Customer | Admin |
|---|---|---|
| Root Directory | platform/apps/customer | platform/apps/admin |
| Framework | Next.js | Next.js |
| Include files outside Root Directory | enabled | enabled |
| Install command from project root | cd ../.. && npm ci | cd ../.. && npm ci |
| Build command | npm run build | npm run build |
| Output directory | default .next | default .next |
| Intended domain | www.mahimaps.com | admin.mahimaps.com |

Select a supported Node runtime compatible with Next 16 (Node 22 LTS is appropriate; confirm available Vercel runtime at deployment). Supply per-environment values from `platform/docs/ENVIRONMENT.md`. These are instructions to validate in a preview build; no Vercel build has been executed remotely. Monorepo deployment is intentional: each app builds independently and both use one authoritative database history. To create separate repositories later, copy the app and versioned shared package into each repository, keep migrations in one designated owner repository and adjust workspace dependency paths; external repository creation requires authorization.

Protect staging/preview URLs with Vercel deployment protection or equivalent and set `INDEXING_ENABLED=false`. Do not give previews production credentials. Keep the admin noindex and authenticated at all times; robots is not access control. Configure exact Auth callback/confirm origins and SMTP invitation templates for every environment.

## Retiring the legacy app safely

The original GitHub main revision before retirement is 94735cdfbb86f81aded4c85d89a9bb44d91bb3e7. Record the actual Ready deployment ID and production branch. The domain may still serve an older Vite deployment even when GitHub contains Next source. Preview Customer before switching traffic. On the Customer project, remove old Vite build/output overrides such as dist, use the Next.js preset and leave the Next output at its default. A fresh staging project and the existing production alias must remain separate until acceptance.

Confirm commercial-use eligibility for the account/team before a business launch. The Admin source still schedules a once-per-minute worker; plan limits may reject it. Verify supported hosting and scheduling before launch, or design and authorize a separate compliant scheduler. Do not remove the working app, switch the production branch, or change DNS just because the cleanup commit builds locally.

### Temporary GitHub-only release hold

This candidate sets Git-triggered Vercel deployments off for main, the release branch and the retirement branch in all three relevant source roots: repository root, Customer and Admin. The production domain may continue serving its exact existing Ready deployment during a GitHub-only merge. The hold does not configure the hosting tenant, disable manual deploys, or affect other branch names. Inspect the actual projects and integrations; remove the main hold only in a separately authorized and staged cutover.

## Database and durable worker

Follow SUPABASE_SETUP and MIGRATION_PLAN. Review `supabase db push --dry-run`, take encrypted database/storage backups, apply migrations once from the authoritative location, then import only reviewed source content. Never run a remote reset or destructive rollback script. SQL changes remain separate from Vercel code rollback.

`platform/apps/admin/vercel.json` schedules `/api/worker` once per minute. It requires a Vercel plan supporting that schedule and server-only `CRON_SECRET`; Vercel supplies `Authorization: Bearer <CRON_SECRET>` for configured cron requests. If the plan lacks minute scheduling, configure an authorized external HTTPS scheduler to make the same GET with that header and disable conflicting cron configuration. Do not put the secret in the query string. The worker schedules reminders/expiry, leases up to 20 configured-channel jobs, processes at most four concurrently and records provider acceptance/failures. Missing email/SMS configuration leaves jobs pending; a saved request is unaffected. Monitor failed/ambiguous jobs and delivery logs. Verify function execution/cron limits in the selected plan before launch.

Set matching preview/revalidation secrets. Configure verified email, optional Messaging Service and signed callback, CAPTCHA, optional map adapter and private-PDF scanner. Use HTTPS. Public uploads are capped at 4 MiB to fit ordinary function-body limits without depending on a beta large-body feature.

## Domain cutover (owner-authorized final action)

Inventory actual DNS, apex/www redirects, mail records, hosting and indexed URLs first. The source's intended canonical origin is `https://www.mahimaps.com`; validate against the actual domain inventory. In Vercel add the customer/admin domains and copy the exact DNS values supplied by Vercel. An authorized DNS administrator changes only the reviewed records; retain SPF/DKIM/DMARC and unrelated records. Redirect apex/noncanonical aliases to the chosen canonical hostname consistently and test HTTPS, one-hop redirects and cookies. Never add admin wildcard access or expose its service secrets.

After staging acceptance and approved cutover: set the production customer canonical URL, enable indexing, rebuild environment-dependent metadata, inspect public robots/sitemap, submit Search Console, test actual mobile requests/quotes and monitor logs. No DNS records were changed during implementation.

## Rollback

Record previous Vercel deployment IDs, domain routing and database/storage backup identifiers before cutover. If code fails, restore the prior deployment/domain routing and stop the new scheduler as needed; preserve all newly received requests/payments. Use additive forward database fixes where possible. If data restore is necessary, obtain explicit authorization, capture a fresh backup, identify post-backup records to replay and restore into an isolated project first. Reconcile counts, references and payment ledgers before switching traffic. Never restore an old database blindly over new customer activity. Rehearse this procedure in staging and record elapsed recovery time.

## Monitoring and release gates

Configure platform errors/alerts, cron failure alerts, failed delivery review, database backup/PITR retention and operations ownership. Scrub personal addresses, contact details, tokens and documents from logs. Run STAGING_ACCEPTANCE.md and retain redacted evidence. Hosted security review, real device/mobile performance and legal/business policy approval are release gates, not completed local checks.

References: [Vercel monorepos](https://vercel.com/docs/monorepos), [cron jobs](https://vercel.com/docs/cron-jobs), [function limits](https://vercel.com/docs/functions/limitations).
