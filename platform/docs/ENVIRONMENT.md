# Environment variables and external values

Copy `.env.example` into each app's `.env.local`; use secret storage in Vercel. Empty values are intentional placeholders. No production credentials were created or discovered.

| Variables | Where | Required value |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL | both | Supabase Project URL |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | both | publishable API key, never secret/service role |
| SUPABASE_SECRET_KEY | both server only | server secret (or legacy service_role); authorized enquiries, throttling, uploads, invites, preview and worker |
| NEXT_PUBLIC_SITE_URL / NEXT_PUBLIC_ADMIN_URL | both | exact respective origins, no trailing path |
| NEXT_PUBLIC_TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY | both | Cloudflare Turnstile widget keys for that environment; enable same provider in Supabase |
| MAHIMAPS_RATE_LIMIT_PROXY | customer server only | Set to netlify on deployments behind Netlify ingress before enabling public writes; omit elsewhere |
| RESEND_API_KEY / EMAIL_FROM | admin server | verified Resend sender API key and mailbox |
| EMAIL_REPLY_TO / OPERATIONS_EMAIL | admin server | approved support and operations inboxes |
| CRON_SECRET | admin server + legacy scheduler | generated independent secret, Bearer auth; not needed for intake-only dispatch |
| INTAKE_EMAIL_ENABLED / INTAKE_EMAIL_WORKER_SECRET / INTAKE_EMAIL_SUPABASE_PROJECT_REF / INTAKE_EMAIL_NOT_BEFORE | Admin Netlify runtime only | scoped opt-in and safety gate; see [intake email setup](INTAKE_EMAIL.md) |
| CONTENT_PREVIEW_SECRET | both server | matching generated secret, 15-minute draft preview signatures |
| REVALIDATION_SECRET | both server | matching generated secret for admin → customer invalidation |
| INDEXING_ENABLED | customer | false in local/staging; true only on approved canonical production |
| MAHIMAPS_BUNDLED_PUBLIC_CONTENT | customer | Optional, defaults off when the CMS is configured. Set to true to serve bundled tours, destinations, services, Gallery and FAQs alongside published CMS records. Matching published records take precedence; private/draft content, policies, and account data are unchanged. Disable after an audited CMS-only handoff. |
| REQUIRE_DOCUMENT_SCAN | admin | true in production to fail closed for unscanned private PDFs |
| DOCUMENT_SCAN_URL / DOCUMENT_SCAN_TOKEN | admin server | optional approved HTTPS binary scanner endpoint/token; required to accept private PDFs when flag true |
| SMS_NOTIFICATIONS_ENABLED | admin | false until Messaging Service is configured and tested |
| TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_MESSAGING_SERVICE_SID | admin server | optional transactional messaging AC/AuthToken/MG credentials, not Verify VA SID |
| SMS_ALLOWED_PREFIXES | admin server | explicitly approved E.164 calling-code prefixes, comma separated |
| NEXT_PUBLIC_GA_ID | customer | optional G-… measurement ID after consent review |
| NEXT_PUBLIC_SEARCH_CONSOLE_VERIFICATION | customer | optional URL-prefix property verification content; DNS domain verification needs no app secret |
| LOCATION_AUTOCOMPLETE_URL / LOCATION_AUTOCOMPLETE_TOKEN | customer server | optional HTTPS provider adapter returning town suggestions; blank retains real local towns/manual input |

Supabase Dashboard secrets, not app variables: Twilio Verify Account SID/AuthToken/VA SID; Auth SMTP host/port/user/password/sender; Auth CAPTCHA secret; Auth JWT/session/security settings. Obtain them from the respective business accounts. No online payment key is required: raw card collection and card checkout are disabled.

Turnstile: create an environment-specific widget, allow the exact localhost/staging/production hostnames, configure the public key and private secret in both apps and enable Turnstile in Supabase Auth. Public contact submissions and contact linking require a successful server check. Do not deploy test bypass keys to production.

Email: verify a domain in Resend, publish its prescribed SPF/DKIM records through the authorized DNS administrator, choose an approved From/Reply-To, set the operations inbox, then configure Supabase custom Auth SMTP separately (Resend SMTP may be used if supported by the account). Test received Auth links and transactional notices separately. An accepted API response is recorded as accepted, not proof of recipient inbox delivery.

On a direct Netlify deployment, set MAHIMAPS_RATE_LIMIT_PROXY=netlify in the Customer project environment (available to Functions at runtime; do not put it in netlify.toml). The enquiry and contact-link rate limiter then uses the platform-provided client IP. Before enabling production, verify ordinary same-origin browser requests from the intended host against staging and do not relax the origin check. Leave the option unset on Vercel and local installs.

Do not send secrets in chat, logs, screenshots or Git. Enter them directly into the intended provider/deployment environment. Restrict preview environments to staging data and approved users.

Optional `PUBLIC_IMAGE_HOSTS`: explicit comma-separated HTTPS hostnames for externally hosted public images, set identically on both servers before building. Default CMS images use the preserved local assets or the public Supabase website-media bucket. Uploads/content changes need no redeploy; changing this infrastructure allowlist requires a rebuild because Next image configuration is built in. Unapproved external image URLs are rejected rather than publishing broken images.
