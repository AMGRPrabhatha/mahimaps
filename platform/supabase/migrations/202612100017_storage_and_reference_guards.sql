begin;
-- Keep uploads below the serverless request-body ceiling; legacy assets remain unchanged.
update storage.buckets set file_size_limit=4194304,allowed_mime_types=array['application/pdf','image/jpeg','image/png','image/webp'] where id in ('driver-documents','payment-evidence');
update storage.buckets set file_size_limit=4194304 where id='website-media';
create function private.validate_all_media_references() returns trigger language plpgsql security definer set search_path='' as $$declare media_url text;begin
 perform pg_advisory_xact_lock(720003);
 for media_url in select new.image_url union all select new.metadata->>'og_image' union all select jsonb_array_elements_text(case when jsonb_typeof(new.metadata->'gallery')='array' then new.metadata->'gallery' else '[]'::jsonb end) union all select value->>'image_url' from jsonb_array_elements(new.body) loop
 if media_url is not null and media_url<>'' then
 if media_url !~ '^(https://[^[:space:]]+|/[^/[:space:]][^[:space:]]*)$' or position(E'\\' in media_url)>0 then raise exception 'Use a local or HTTPS media URL';end if;
 if exists(select 1 from public.media_assets where media_assets.url=media_url and archived_at is not null) then raise exception 'Archived media cannot be referenced';end if;
 end if;end loop;return new;
end $$;
create trigger validate_all_media_references before insert or update on public.content_entries for each row execute function private.validate_all_media_references();
revoke execute on function private.validate_all_media_references() from public,anon,authenticated;
commit;
