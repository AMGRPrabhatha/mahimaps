# Transactional intake emails

Shared Taxi and Private Transfer requests create their Admin Ride Requests row, in-app notices and newly tagged email jobs in one transaction. Contact Enquiries create their corresponding Admin row and two email jobs in one transaction. If the store fails, no message is queued. The operations mailbox receives the submitted contact and request details and an authenticated Admin link. The traveller receives only a brief receipt, its reference, and (for rides) a clear statement that it is not a booking confirmation. For rides, a traveller email is sent only when the Auth account has a verified email; a phone-only legacy account can still submit but receives no email. A Contact receipt goes to the visitor’s submitted email address.

## Before enabling

1. Confirm the intended database and apply the additive migration 029 using the explicit project reference after reviewing a dry run. Keep Supabase Auth SMTP unchanged. Only new tagged jobs are eligible for this worker. Nothing backfills old records.
2. Keep the Netlify Admin site’s Base directory at **platform** and Package directory at **platform/apps/admin**. Its configuration sets Functions directory to **apps/admin/netlify/functions** relative to that Base. If a dashboard override is used, confirm the deploy log resolves that same directory. The Admin deploy—not Customer—should show **dispatch-intake-email** as **Scheduled**. A published Netlify deploy runs this every five minutes (UTC); unpublished Deploy Previews do not. No separate Vercel cron, Render job, Netlify add-on, or public scheduler URL is required. Do not enable another scheduler for the same route.
3. In the Customer Netlify project, set the server-only Supabase and Turnstile keys before testing Contact. For the direct Netlify ingress use **MAHIMAPS_RATE_LIMIT_PROXY=netlify** and verify an ordinary same-origin Contact submission on the approved staging host. Leave this variable unset elsewhere. Supabase Auth public keys alone can save a signed-in ride but do not enable Contact.
4. In the Admin Netlify project, set the values below in the dashboard for the intended deploy context. Do not put credential values into Git, netlify.toml, public variables, or chat. Preview deployments should leave mail disabled. A bare Netlify site URL is a published environment even if you call it a preview, so keep the flag off there until expressly ready.

| Setting | Value |
| --- | --- |
| NEXT_PUBLIC_ADMIN_URL | Exact HTTPS Admin origin, matching the Netlify runtime URL (its primary public origin) |
| NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY | Same approved project as Customer; Supabase secret stays server-only |
| RESEND_API_KEY | Dedicated sending-access API key for the verified sender domain; not the Supabase Auth SMTP credential |
| EMAIL_FROM | Approved Resend-verified sender; display format such as MahiMaps <sender@verified-domain.example> or one bare sender |
| OPERATIONS_EMAIL / EMAIL_REPLY_TO | The business-approved monitored mailbox; keep actual addresses in the dashboard, not in this repo |
| INTAKE_EMAIL_WORKER_SECRET | Independent random bearer secret, for example 64 hexadecimal characters; do not reuse CRON_SECRET |
| INTAKE_EMAIL_SUPABASE_PROJECT_REF | The exact approved Supabase project reference; mismatches stop dispatch |
| INTAKE_EMAIL_NOT_BEFORE | Explicit UTC activation timestamp in ISO format ending Z. Set it just before the first authorized submission, after any old tests you do not want to send. |
| INTAKE_EMAIL_ENABLED | Leave false until the mailbox, sender, project, cutoff and real staging checks are approved; then set true on Admin only. |

The mailboxes and app transport are separate. Spacemail can receive the operations message and customer replies without the app using its mailbox password or touching mail DNS. Resend API acceptance is not inbox delivery; verify actual receipt in the designated mailbox and a separate controlled traveller inbox in a staging test before announcing it. Resend account rate, daily and monthly limits apply; each successfully stored intake normally consumes two sends. Netlify Free schedules and functions are metered; a five-minute schedule is approximately 8,640 invocations in 30 days. No paid upgrade, quota change or new provider has been assumed.

## Failure and rollback

The intake worker reads only fresh tagged email jobs from the explicit cutoff, no old backlog, SMS, quotes, or reminders. It claims at most four at a time. Each email uses a stable Resend idempotency key and its own retry/decision; a temporary failure for either recipient does not prevent the other message or roll back the stored request. If a provider reference is already stored, the job is finalized without sending again. If an earlier attempt remains uncertain near the provider’s 24-hour idempotency window, the job stops for review instead of silently sending another copy. Check Admin Delivery Logs before any manual recovery. Setting the enable flag false on the published Admin deployment disables new dispatch; keep the records and outbox during rollback.

Sources: [Netlify Scheduled Functions](https://docs.netlify.com/build/functions/scheduled-functions/), [Netlify Functions environment](https://docs.netlify.com/build/functions/environment-variables/), [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys), [Spacemail clients](https://www.spaceship.com/knowledgebase/connect-spacemail-to-email-client/).
