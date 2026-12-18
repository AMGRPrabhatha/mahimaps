# Supabase: exact environment setup

The code is locally verified. No hosted project or provider has been configured by this implementation. Repeat these steps in development and staging before production. Keep each environment in a different Supabase project.

## Project and keys

1. In Supabase Dashboard create a project, select the intended region and store its database password in the deployment secret manager. Record the project reference from its URL.
2. Project Settings → API / API Keys: copy the project URL to `NEXT_PUBLIC_SUPABASE_URL` and the publishable key to `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Copy a server secret key to `SUPABASE_SECRET_KEY` on both applications. A legacy `service_role` key is supported where a new secret key is unavailable. Never use a secret/service-role key as the publishable key.
3. Copy `platform/.env.example` to each application's `.env.local`. Fill the placeholders, keep files out of Git, and set the same project URL/keys in both applications. Use `http://localhost:3000` and `http://localhost:3001` for the two public origins during local testing. Production origins are `https://www.mahimaps.com` and `https://admin.mahimaps.com` only after approved domain inventory/cutover.
4. Generate independent `CRON_SECRET`, `CONTENT_PREVIEW_SECRET` and `REVALIDATION_SECRET` values with `openssl rand -hex 32`. The preview/revalidation secrets must match across both apps. The cron secret belongs to the admin app and its authorized scheduler. Do not expose any through `NEXT_PUBLIC_`.

## Apply the authoritative migration history

Install the supported Supabase CLI. From the repository root:

```sh
cd platform
supabase login
supabase link --project-ref YOUR_STAGING_PROJECT_REF
supabase migration list
supabase db push --dry-run
supabase db push
```

The CLI prompts for credentials. Confirm the project reference before the final command. These commands are instructions, not actions already executed against a hosted database. All 25 migrations in `platform/supabase/migrations` are authoritative; do not copy them into a second history or run `db reset` remotely. For a project with unrelated existing tables, inventory and back it up first, then rehearse compatibility in an isolated copy. New migrations must be forward-only once applied remotely. Supabase's [migration workflow](https://supabase.com/docs/guides/deployment/database-migrations) documents CLI deployment.

Verify in SQL Editor (privileged read-only inspection):

```sql
select tablename, rowsecurity from pg_tables where schemaname='public';
select id,public,file_size_limit,allowed_mime_types from storage.buckets;
select schemaname,tablename from pg_publication_tables where pubname='supabase_realtime';
```

Every application table must have RLS. The migrations create `website-media` (public), `driver-documents` (private), `payment-evidence` (private), each with a 4 MiB limit. Public images accept JPEG/PNG/WebP; private buckets additionally allow PDF. Images are actually decoded and re-encoded to WebP, with thumbnail/medium variants for public media. Application endpoints authorize first; there are no general browser upload/write policies. Private downloads use role-checked signed URLs lasting 60 seconds. Set `REQUIRE_DOCUMENT_SCAN=true` and configure an HTTPS `DOCUMENT_SCAN_URL`/token to enable private PDFs in production; without a scanner PDFs fail closed. Scanner contract: authenticated POST with binary body and Content-Type, 2xx JSON `{"clean":true}` only for clean documents. Images do not need a PDF scanner.

## Authentication

Authentication → URL Configuration: set Site URL to the customer origin. Add exact URLs for both origins:

- `/auth/callback`
- `/auth/confirm`

Add separate localhost and approved staging origins. Avoid wildcard production redirects. Both routes sanitize the next path. Email OTP/magic links are supported; password login/reset is intentionally not enabled. Enable Email provider and confirmation. Configure custom Auth SMTP with a verified sender (separate from the application's Resend API adapter). Keep secure email change enabled so both old and new addresses confirm changes.

For magic-link email include `{{ .ConfirmationURL }}` and optionally `{{ .Token }}` for manual code entry. For the **Invite user** template, target the admin origin explicitly:

```html
<a href="https://admin.mahimaps.com/auth/confirm?token_hash={{ .TokenHash }}&amp;type=invite&amp;next=/">Accept administrator invitation</a>
```

Use the staging admin origin in staging. The token-hash route establishes the SSR session; do not substitute an implicit hash-fragment redirect that the server cannot read. Configure email-change templates with supported confirmation URLs; test both confirmations. Invite and verify the initial owner using [ADMIN_SETUP.md](ADMIN_SETUP.md), then enroll and challenge TOTP. All operational access requires AAL2 in both server and database.

Enable Phone Auth → Twilio Verify, with the credentials described in [TWILIO_SETUP.md](TWILIO_SETUP.md). Enable Turnstile CAPTCHA in Supabase Auth security settings and set matching site/secret values in both apps. Set signup/OTP/verification rate limits appropriate to the budget and monitor them; the UI cooldown is additional to provider enforcement. See [Supabase CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha).

Customers link a verified contact while signed in before using a second sign-in method. A verified change keeps the same UUID/profile. The server reserves hashed phone targets and rejects other existing/pending identities before OTP and checks the verified UUID afterward. Existing separate accounts require verified owner-assisted recovery; no automatic identity merge. Supabase documents a [pending phone-change ambiguity](https://supabase.com/kb/troubleshooting/unexpected-behavior-with-authupdateuser-phone-phone-linked-to-incorrect-user-id-45368f); review stale pending changes with Supabase support rather than blindly altering managed Auth records. Test this with actual staging Auth before launch.

## Storage, Realtime and content

The migrations add notifications to `supabase_realtime`. Dashboard → Database → Replication/publication should show `public.notifications`; do not add private manifests/finance tables for customer channels. The notification bell/list subscribe with the current session and use polling on reconnect. RLS scopes recipients. Test two customers, support, finance, content, operations and owner using real Auth sessions.

From `platform`, with staging URL and server secret supplied through a protected environment:

```sh
npm run import:content
npm run import:content -- --apply
```

First command is dry-run only. Second creates missing content without overwriting existing CMS changes. Expected source inventory: 12 tours, 6 destinations, 13 FAQs, 3 draft unverified testimonials, 3 services, 11 public pages, 28 gallery records. Existing image URLs remain backed by preserved public assets. Compare counts/checksums and review content before production. Policies remain drafts until owner approval.

## Required hosted acceptance

Run [STAGING_ACCEPTANCE.md](platform/docs/STAGING_ACCEPTANCE.md) with actual Auth JWTs, invitations/TOTP, Storage HTTP and Realtime. Repeat migration/import into a clean staging project, rehearse backup restoration, then obtain cutover approval. Local SQL fixtures deliberately emulate Auth claims/storage tables and do not establish hosted integration success.
