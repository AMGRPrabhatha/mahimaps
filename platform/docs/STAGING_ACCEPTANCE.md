# Hosted acceptance — pending external configuration

Do not mark these steps passed until executed against the real staging Supabase/provider/deployment environment. Use authorized test contacts and isolated test records, never production fixtures. Record date, commit, environment, role, expected/actual result and redacted provider/log IDs.

- [ ] Apply all migrations to a clean staging project; verify RLS, grants, bucket MIME/4 MiB limits, Realtime publication and backup restore.
- [ ] Run source import dry-run/apply, compare per-kind counts and all legacy asset checksums; ensure draft testimonials/policies are not public.
- [ ] Customer email signup/code/magic link, return path/form preservation, logout/session refresh; international real OTP wrong/expired/resend/CAPTCHA/rate-limit tests.
- [ ] Link verified phone/email to the same UUID. Attempt another customer's existing/pending number and ensure rejection/recovery. Verify secure email change confirmations.
- [ ] Invite owner/admin with the real email template, enroll/challenge TOTP and verify AAL1 cannot query privileged records; test owner, operations, support, content and finance independently.
- [ ] Three independent customers request Unawatuna, Mirissa, Matara → Udawalawe. Verify one request/reference each, duplicate protection, acknowledgement queue and persistent admin notification.
- [ ] Admin groups all three, orders three pickups then drops, assigns verified driver/vehicle, creates individual prices LKR 4500/4500/4000 and cost LKR 10000; sends quotations.
- [ ] Each customer accepts only their own quote; other-customer REST/RPC/URL attempts fail. Admin confirms separately; each customer sees only their own price/stops and approved assigned driver/vehicle details.
- [ ] Check capacity/luggage/child seats, distinct compatible drop-offs, invalid windows, duplicate assignment, driver/vehicle overlap and concurrent submissions under actual hosted transactions.
- [ ] Cancel one booking: other two remain independent, trip flagged, refund separately reviewed. Reopen confirmed arrangements: fresh quotations/acceptance required, historical snapshots/payments unchanged.
- [ ] Private transfers, return/custom requirements, all request/enquiry categories and profile/export/deletion review workflows persist and remain isolated.
- [ ] Cash/bank/partial/refund payments, evidence and payouts, idempotency and exact currency-separated reports; verify finance/support/customer leakage restrictions.
- [ ] Realtime notification bells/unread/history and reconnect/poll fallback as separate users, worker while apps closed, actual acknowledgement/quote/booking/cancellation emails; simulate provider outage and retry without deleting requests or duplicating delivery.
- [ ] If SMS enabled, real Messaging Service send, signed callback, allowed-country denial and ambiguous failure review. Record API acceptance separately from delivery.
- [ ] Upload actual images, check stripped WebP/variants, invalid bytes/size/auth rejection; private documents/evidence have no anonymous URL. Test configured scanner with clean/rejected PDFs.
- [ ] CMS create/edit/draft/preview/publish/unpublish/archive; page, homepage, tour/destination/service/FAQ/blog/gallery/settings/SEO changes appear without redeploy. Reference-aware replacement/deletion and rename redirect work.
- [ ] Owner approves policies, retention, genuine testimonials/contact/community facts, transport/insurance/license verification process; publish approved legal pages only.
- [ ] Desktop/iOS/Android/tablet request-to-booking journey, keyboard/reduced-motion/navigation/modal focus and screen-reader forms; no horizontal overflow.
- [ ] Canonicals/unique metadata/OG/JSON-LD/brand icons/crawlable links, sitemap/noindex/robots, legacy URLs and redirect chains. Validate structured data and indexing with Search Console; sitelinks cannot be guaranteed.
- [ ] Measure mobile Lighthouse/equivalent and field monitoring. Record actual LCP/INP/CLS; local unthrottled metrics are not field performance evidence.
- [ ] Verify staging protection, production credentials isolation, monitoring alerts, scheduler plan and backup/rollback rehearsal. Obtain explicit authorization for production deploy/DNS cutover.

Local tests already establish application/SQL regressions. They do not replace these actual hosted Auth, Storage, Realtime, email, SMS, CAPTCHA, deployment and device checks.
