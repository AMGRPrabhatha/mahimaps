# Content and media management

Sign in to the separate admin application and verify TOTP. Owner/content roles manage normal content; only owner publishes legal policies. All edits are stored in Supabase with audit records. Public reads select published content only; no redeploy is required.

## Homepage and normal pages

Website Settings → Homepage hero: edit title, description, hero/intro image and CTA labels. Use the media-library selector or an approved local/HTTPS image path. Homepage composition offers ten predefined sections, show/hide, move buttons/drag ordering, title and introduction overrides. Settings also manage real contact information, social links, footer introduction, home SEO and the disabled-by-default WhatsApp community invite. Only approved HTTPS WhatsApp invite hosts are accepted.

Website Pages → create/edit structured headings, text, lists and optional photographs/alternative text; move or remove sections. Plain text rendering prevents unrestricted HTML/scripts. Existing routes (About, Tours, Vehicles, Gallery, Contact, Shared Taxi, Private Transfers, FAQ, How It Works, Blog, Destinations) retain their functional templates and forms. Homepage is managed through dedicated settings rather than a duplicate `/home` page.

Tour Packages add duration, itinerary sections, inclusions/exclusions, pricing notes, gallery and related destinations/services. Destinations add location, travel information, attractions, gallery and related tours/services. Services, testimonials, FAQs and blog articles share draft/publish/archive, sorting, safe slugs and SEO controls. Do not publish unverified testimonials, invented fares, operational availability or legal assurances. Imported testimonials stay draft until owner verification.

## Preview and publishing

Save a draft, open its record, choose the signed website preview. The server issues a 15-minute HMAC link for only that entry. It is noindex/no-store/no-referrer; anyone possessing the link can view that one draft until expiry. Treat links as internal. Both apps must share `CONTENT_PREVIEW_SECRET`; no global anonymous draft policy exists. Preview shows the structured content body; the full functional page template remains visible after staging publication.

Publication controls are draft, published or archived. Unpublish by selecting draft. Preserve established page/service slugs; the database locks protected template slugs. Renaming a custom published article/tour/destination creates a permanent redirect and preserves original publication time. Use SEO Management for reviewed explicit redirects; loops, chains and private-route redirects are rejected. Do not create duplicate page/service records for a single route.

Metadata supports title, description, OG title/description/image, noindex and fallbacks. Noindex entries are excluded from sitemap. CMS changes invalidate the admin layout and call the protected customer revalidation endpoint when configured. Public pages/sitemap render dynamically from published data; request-scoped deduplication does not retain drafts or stale content between visitors. Existing image paths remain intact.

## Gallery and media

Media Library supports multiple files, drag/drop, previews, real upload progress and error feedback. Each image needs alternative text, a title (filename fallback) and category. Uploaded images start unpublished. Gallery lets you edit captions/category/sort order and publish/unpublish. JPEG/PNG/WebP up to 4 MiB are decoded, stripped and re-encoded to WebP, with medium/thumbnail variants. Native gallery dialogs support keyboard Escape/focus and mobile layouts.

Reference-aware Replace updates approved references before archiving the old asset. Archive rejects media still used by content/settings. Safe deletion only follows resolved references and removes known variants. Do not manually delete Storage objects referenced by CMS records. Original static assets are preserved and cannot be destroyed through a Storage deletion.

Driver/vehicle documents and payment evidence use separate private buckets and role-checked 60-second signed URLs. Never place them in public media. Private PDF upload requires the configured scanner when `REQUIRE_DOCUMENT_SCAN=true`; do not disable this to bypass a production scanner outage. A failed upload never creates a successful media record.

## Policies and publication approval

Create approved Privacy, Terms, Cancellation, Shared Travel and Payment/Refund policies as structured pages at their canonical slugs. Draft fallback text is for staging only; production indexing mode does not publish fallback policies. Owner approval must cover actual retention periods, transport/licence/insurance requirements and data rights handling. Export/deletion review requests are operational records; owner carries out verified lawful deletion/retention, not an automatic destructive purge.

External public image hosts must be explicitly approved in PUBLIC_IMAGE_HOSTS on both deployments; public Supabase website-media and preserved local assets work by default. API mutations require the exact target application origin; a customer-site origin cannot authorize an admin-site mutation.
