-- Required server-only grants for projects that do not auto-expose new tables.
-- No PUBLIC/anon/authenticated grants, broad defaults, data changes, or blanket DML.
begin;

-- The signed customer-app CMS preview reads a draft via the server-only client.
-- The opt-in source-content importer also checks a full-table count on these two
-- tables and uses an insert with ON CONFLICT DO NOTHING, never updates/deletes.
grant select on table public.content_entries, public.media_assets to service_role;
grant insert (kind, slug, title, summary, body, image_url, image_alt, category,
              metadata, status, sort_order, published_at)
    on table public.content_entries to service_role;
grant insert (path, url, title, alt, caption, category, published, sort_order, bytes)
    on table public.media_assets to service_role;

-- The importer needs only the conflict key and the three fields it inserts.
-- Do not grant table-wide SELECT on site settings: some values are private.
grant select (key), insert (key, value, public)
    on table public.site_settings to service_role;

commit;
