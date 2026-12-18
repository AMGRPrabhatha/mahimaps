# Migration strategy

The supplied project has no database schema/driver, customer store or persisted booking data. Its backend sends emails only. Therefore no production database backup or data migration has occurred. Source archive: /private/tmp/mahimaps-before-v2.tar.gz, excluding secrets, dependencies, Git and build output. It is temporary; copy a protected version to the owner’s backup system before relying on it.

Preservation inventory: all original source/assets remain in place. platform/docs/asset-inventory.json records image paths, sizes and SHA-256. The customer app includes exact asset copies. packages/core/src/legacy-content.json captures 12 tours, 4 vehicle categories, 28 gallery records, 8 FAQs and 3 unverified testimonials. Existing discounts, ratings and testimonials stay in the archive; unsupported claims are not published by import. Contact/social links and legacy anchors are preserved. There are no password credentials to migrate from the supplied source.

Staging rehearsal:

1. Ask the hosting owner to identify any separate production database, email-submission archive, object storage and indexed URLs omitted from this checkout. Obtain encrypted backups before touching those systems.
2. Inventory tables/collections, relationships, image references, customer consent and counts. If another database exists, design a source-specific transformation after inspecting its actual schema; no speculative importer should overwrite unknown production data.
3. Create a fresh staging Supabase project and apply versioned migrations. Import source content with `npm run import:content` (dry run) then the script’s --apply mode using staging-only server credentials. Upserts ignore existing records, preserving CMS edits. Repeated import does not duplicate content.
4. Compare tour/gallery/FAQ counts, image checksums, references and public routes. Check unpublished testimonials remain hidden. Verify source images continue resolving, then optionally migrate them to Storage with validated rewritten references. Do not delete source images during that transition.
5. Rehearse the full three-customer scenario, policies, storage and notifications. Run restore into another isolated project; compare counts and relationships. Review auth identity recovery if any external customer store is discovered. Never import plaintext passwords.
6. Prepare delta capture, freeze/maintenance window if needed, rollback traffic plan and owner approval. Apply production migration without resets. Validate counts and business flows after cutover; retain old source and encrypted backup under the agreed retention policy.

Redirect mapping: platform/docs/redirect-map.csv retains all known routes. Add discovered indexed legacy URLs before launch; detect collisions and avoid redirect chains.

The completion source backup is /private/tmp/mahimaps-platform-before-completion.tar.gz. It is also temporary and excludes live credentials. Final local preservation check compared 100 original files with zero changes and all 61 copied asset checksums without mismatch. Current importer extends the preserved eight FAQs with five genuine service explanations (13 total), and creates 11 editable template pages. These are content records, not fabricated customer/financial production fixtures. No live database backup, transform/import or restore is claimed as executed.

For an accessible live PostgreSQL source, use a protected pg_dump custom-format export and test pg_restore in an isolated destination before migration. Inventory Auth and Storage separately; do not copy raw/plaintext passwords or assume database backup contains object binaries. For another source technology, inspect its actual export/schema before creating a source-specific transform. Retain export checksums, per-entity counts, rejected/duplicate mappings and relationships; never invent a migration against an unknown system.
