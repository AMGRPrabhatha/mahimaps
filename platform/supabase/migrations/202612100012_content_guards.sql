begin;
create function private.validate_content_input() returns trigger language plpgsql security definer set search_path='' as $$declare section jsonb;url text;begin
 perform pg_advisory_xact_lock(720003);
 if new.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(new.summary)>15000 or jsonb_array_length(new.body)>40 then raise exception 'Invalid content fields';end if;
 for section in select value from jsonb_array_elements(new.body) loop
 if jsonb_typeof(section)<>'object' or section ? 'text' and jsonb_typeof(section->'text')<>'string' or section ? 'heading' and jsonb_typeof(section->'heading')<>'string' then raise exception 'Use structured text sections';end if;end loop;
 for url in select v from (values(new.image_url),(new.metadata->>'og_image'))q(v) where v is not null and v<>'' loop
 if url !~ '^(https://[^[:space:]]+|/[^/[:space:]][^[:space:]]*)$' or position(E'\\' in url)>0 then raise exception 'Use HTTPS or local image paths';end if;end loop;
 if new.kind='page' and new.slug in ('privacy-policy','terms-and-conditions','cancellation-policy','shared-travel-terms','payment-and-refund-policy') and new.status='published' then perform private.require_role(array['owner']::public.admin_role[]);end if;
 return new;
end $$;
create trigger validate_content_input before insert or update on public.content_entries for each row execute function private.validate_content_input();
create function private.validate_setting_input() returns trigger language plpgsql security definer set search_path='' as $$begin
 if jsonb_typeof(new.value)<>'object' then raise exception 'Setting must be an object';end if;
 if new.key='homepage_sections' then
 if jsonb_typeof(new.value->'sections')<>'array' or jsonb_array_length(new.value->'sections')<>10 or(select count(distinct value->>'key') from jsonb_array_elements(new.value->'sections'))<>10 or exists(select 1 from jsonb_array_elements(new.value->'sections')s where s->>'key' not in ('intro','destinations','how_it_works','tours','routes','services','testimonials','gallery','faq','contact') or jsonb_typeof(s->'enabled')<>'boolean') then raise exception 'Invalid homepage section composition';end if;
 end if;return new;
end $$;
create trigger validate_setting_input before insert or update on public.site_settings for each row execute function private.validate_setting_input();
-- Add a permitted structured setting while keeping the existing authorization and URL checks authoritative.
alter function public.save_setting(text,jsonb,boolean) rename to save_setting_legacy;
revoke execute on function public.save_setting_legacy(text,jsonb,boolean) from public,anon,authenticated;
create function public.save_setting(setting_key text,setting_value jsonb,is_public boolean) returns void language plpgsql security definer set search_path='' as $$begin
 perform private.require_role(array['owner','content']::public.admin_role[]);
 if setting_key='homepage_sections' then insert into public.site_settings(key,value,public) values(setting_key,setting_value,true) on conflict(key) do update set value=excluded.value,updated_at=now();else perform public.save_setting_legacy(setting_key,setting_value,is_public);end if;
end $$;
revoke execute on function public.save_setting(text,jsonb,boolean),private.validate_content_input(),private.validate_setting_input() from public,anon;
grant execute on function public.save_setting(text,jsonb,boolean) to authenticated;
commit;
