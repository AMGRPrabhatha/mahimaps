begin;
create function public.save_content_entry(p jsonb,record_uuid uuid default null) returns uuid language plpgsql security definer set search_path='' as $$declare previous public.content_entries;result uuid;old_path text;new_path text;prefix text;begin
 perform private.require_role(array['owner','content']::public.admin_role[]);
 if record_uuid is not null then select * into strict previous from public.content_entries where id=record_uuid for update;if p->>'kind' is distinct from previous.kind then raise exception 'Content type cannot be changed';end if;end if;
 result:=public.manage_record('content_entries',p,record_uuid);
 if previous.id is not null and previous.status='published' and previous.slug is distinct from p->>'slug' then
 prefix:=case previous.kind when 'page' then '/' when 'tour' then '/tours/' when 'destination' then '/destinations/' when 'blog' then '/blog/' when 'service' then '/services/' else null end;
 if prefix is not null then old_path:=prefix||previous.slug;new_path:=prefix||(p->>'slug');perform pg_advisory_xact_lock(720002);update public.redirects set destination=new_path where destination=old_path;perform public.save_redirect(old_path,new_path);end if;
 end if;return result;
end $$;
create function private.content_publication_dates() returns trigger language plpgsql security definer set search_path='' as $$begin
 if new.kind='page' and new.slug in ('home','login','account','auth','api','preview','sitemap','robots','manifest') then raise exception 'Reserved page slug; edit the dedicated settings or customer workflow instead';end if;
 if TG_OP='UPDATE' and new.kind is distinct from old.kind then raise exception 'Content type cannot be changed';end if;
 if new.status='published' then if TG_OP='UPDATE' and old.published_at is not null then new.published_at:=old.published_at;elsif new.published_at is null then new.published_at:=now();end if;end if;return new;
end $$;
create trigger content_publication_dates before insert or update on public.content_entries for each row execute function private.content_publication_dates();
revoke execute on function public.save_content_entry(jsonb,uuid),private.content_publication_dates() from public,anon;
grant execute on function public.save_content_entry(jsonb,uuid) to authenticated;
commit;
