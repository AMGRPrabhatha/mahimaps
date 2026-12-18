# Twilio Verify and transactional SMS

## Phone authentication through Supabase

1. Create/upgrade the business's Twilio account. Console → Account Info: securely obtain Account SID (`AC…`) and Auth Token. Restrict console access, enable account MFA and configure spend alerts.
2. Console → Verify → Services → Create service. Use an approved MahiMaps friendly name, enable SMS and copy the Verify Service SID (`VA…`). Configure permitted international destinations under Verify Geo Permissions, Fraud Guard and service rate limits. Select intended traveler countries explicitly; do not assume only +94 numbers are supported.
3. Supabase Dashboard → Authentication → Sign In / Providers → Phone: enable phone sign-in, select **Twilio Verify**, enter Account SID, Auth Token and Verify Service SID in the supported provider fields, then save. These Verify secrets belong in Supabase, never client JavaScript. Follow [Supabase phone authentication](https://supabase.com/docs/guides/auth/phone-login) and [Twilio Verify setup](https://www.twilio.com/docs/verify/quickstarts).
4. Enable Auth CAPTCHA (Turnstile) and Supabase OTP send/verify limits. The application uses E.164, country-code selection, real Supabase signInWithOtp/verifyOtp, safe provider errors and a 60-second resend cooldown. Contact linking adds server CAPTCHA, durable rate limits, pending identity checks and post-verification UUID checks. Codes are never stored in application tables or logged.
5. Configure approved redirects/SMTP as in SUPABASE_SETUP. Email magic-link/code remains an alternative when roaming SMS is unavailable.

## Actual delivery testing

Use numbers whose owners authorized testing, from at least two intended international calling codes. Trial accounts generally require verified destination numbers and have delivery restrictions; inspect current account restrictions and destination registrations in Twilio before production. Console test credentials do not prove Verify delivery. Configure funding, permitted countries, regulatory/sender requirements and production account status before the production test.

In staging, request a code, inspect Supabase and Twilio delivery records, enter the received code, verify the resulting authenticated UUID/profile, resend after cooldown, and test wrong/expired codes, rate limits and CAPTCHA failure. Link a new verified contact to the same account and test sign-in with each method. Test collision with a different account/pending verification; it must fail with recovery guidance. Never use test OTP overrides or fabricated success in production. Record redacted delivery IDs and timestamps in the hosted acceptance report. No such real delivery test was performed locally.

## Optional booking SMS: separate from Verify

Verify cannot send arbitrary booking messages. The server adapter uses a separate [Twilio Messaging Service](https://www.twilio.com/docs/messaging/services) with an approved sender pool and destination permissions.

Set on the **admin server** only:

```dotenv
SMS_NOTIFICATIONS_ENABLED=true
TWILIO_ACCOUNT_SID=YOUR_AC_SID
TWILIO_AUTH_TOKEN=YOUR_AUTH_TOKEN
TWILIO_MESSAGING_SERVICE_SID=YOUR_MG_SID
SMS_ALLOWED_PREFIXES=+94,+44
```

Choose the actual approved calling-code prefixes; the example is not a recommendation to enable countries. Keep the feature false until real staging tests pass. The callback URL is `https://admin.mahimaps.com/api/sms-status` (staging origin in staging); the adapter supplies it on each message. It must be publicly reachable with the exact configured scheme/host/path for Twilio signature validation. Callbacks record provider status; API acceptance is not handset delivery. Optional messaging credentials are independent of Supabase Verify configuration.

Customer preference and verified contacts determine the queued channel; operations notices use email. No marketing/group broadcasts occur. Permanent failures become failed jobs; transient email failures retry with leases/backoff; uncertain SMS transport failures require owner review before explicit retry to avoid duplicate charges. Check provider logs before retrying. Sender registration, cost, geographic permissions and delivery remain external configuration gates.
