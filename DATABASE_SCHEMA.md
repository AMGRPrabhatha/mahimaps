# Database schema

Authoritative migration directory: `platform/supabase/migrations/`. Apply all files once, in filename order, through Supabase CLI migrations or controlled SQL deployment. Do not run a database reset against production.

| Entity | Purpose and visibility |
|---|---|
| profiles | One profile per auth.users UUID; own read, selected admin read; verified contacts synchronize from Auth |
| admin_profiles | Invitation-only role and active flag; self read for MFA enrollment, owner management |
| drivers, vehicles | Private service provider records, verification dates, capacities, authorized driver association |
| driver_documents, vehicle_documents | Private bucket object references and expiry dates |
| ride_requests | Independent customer requirements, consent version, unique reference and idempotency key |
| trips | Shared/private grouping, assigned driver/vehicle, UTC schedule, status and review flag |
| trip_bookings | One active assignment per request; separate customer reference, status and accepted snapshot |
| trip_stops | Unique ordered pickup/drop-off per booking; exact addresses stay admin-private |
| quotations | Immutable versioned journey/price snapshots; one current version per request |
| trip_finances | Restricted driver charge, other direct costs and pricing method |
| payments, driver_payouts | Append-only cash/bank/refund records, currency, integer minor units and idempotency |
| internal_notes | Administrative request notes, never customer fields |
| booking_status_history, audit_logs | Actor, transition/action, record and UTC time; no secrets in audit snapshots |
| notifications, notification_reads | Customer-owned or operations-scoped records and independent read markers |
| notification_outbox, notification_delivery_logs | Durable external delivery leases, retry counts, deduplication and results |
| content_entries | Published/draft/archived page, tour, destination, service, blog, FAQ and testimonial records |
| media_assets | Dynamic gallery captions, alt text, category, publication, ordering, archival and storage paths |
| site_settings, redirects | Approved website settings and relative canonical redirects |
| contact_enquiries | Persisted general/tour/destination/support enquiries and follow-up status |
| private.rate_limits | Atomic persistent submission throttling buckets; not API exposed |

UUID primary keys, foreign keys, status checks, lookup indexes and UTC timestamps are used throughout. Money is stored as bigint minor units, with SQL ledger checks and SQL report totals. No currency conversion is implied; reports keep currencies distinct. Pricing targets do not automatically distribute a trip price among customers.

RPCs include create_ride_request, save_trip, send_quotation, respond_quotation, confirm_trip, cancel_booking, progress_trip, progress_booking, record_payment, record_payout, customer_bookings, manage_record, save_setting, save_finances, set_admin_role and leased outbox operations. Customer bookings RPC exposes only the signed-in customer’s price, stops and approved confirmed driver contact/vehicle fields. It never returns the manifest, licence data, internal expenses or another customer’s price.

All public tables enable RLS. Anonymous reads are limited to published content/media and public settings/redirects. Customer write privileges on tables are revoked. Admin roles are owner, operations, support, content and finance; database checks require AAL2, including in RPCs. `private` is not an exposed PostgREST schema. No admin role is derived from client-editable user metadata.

Media safety uses an advisory lock shared by reference changes and archive/replace RPCs. Referenced assets cannot be archived/deleted; replacement updates supported content/homepage references transactionally. Archived URLs cannot be newly referenced. Legacy duplicate gallery usages retain separate source-entry identities, preserving all 28 original records.

Continuation migrations 009–025 add media variants, channel-aware delivery leases/results/recovery, exact unread counts, draft quotation publication/visibility, role-safe read models/selectors/analytics, structured content/settings guards, source-preserving slug redirects, account history/data export helpers, exact financial JSON projections, confirmed-trip reapproval and phone-link reservations. Private reservations store hashed targets and expiry, never OTP codes. There are 25 migrations total; original 001–008 remain unchanged.

RPC read models return aggregate minor-unit amounts as decimal strings to preserve exactness in JSON/JavaScript. Individual entered amounts stay within safe integer bounds. Driver costs, payout obligations and whole manifests remain admin-private. Different drop-offs retain separate per-booking stops and are validated on each route segment.
