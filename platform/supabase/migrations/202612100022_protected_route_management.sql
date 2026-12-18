begin;
create function private.protect_template_slugs() returns trigger language plpgsql security definer set search_path='' as $$begin
 if TG_OP='UPDATE' and new.slug is distinct from old.slug and((old.kind='page' and old.slug in('about','tours','destinations','vehicles','gallery','contact','shared-taxi','private-transfers','how-it-works','faq','blog','driver-community'))or(old.kind='service' and old.slug in('shared-taxi','private-transfers','island-tours','vehicle-categories'))) then raise exception 'Established template URLs are preserved; edit the content without changing its slug';end if;return new;
end $$;
create trigger protect_template_slugs before update on public.content_entries for each row execute function private.protect_template_slugs();
revoke execute on function private.protect_template_slugs() from public,anon,authenticated;
commit;
