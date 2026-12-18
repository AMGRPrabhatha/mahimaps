begin;
alter table public.media_assets add column archived_at timestamptz;
create function public.archive_media(asset uuid) returns jsonb language plpgsql security definer set search_path='' as $$ declare item public.media_assets; begin
 perform private.require_role(array['owner','content']::public.admin_role[]);
 perform pg_advisory_xact_lock(720003);
 select * into strict item from public.media_assets where id=asset for update;
 if exists(select 1 from public.content_entries where image_url=item.url or position(item.url in body::text)>0 or position(item.url in metadata::text)>0) or exists(select 1 from public.site_settings where position(item.url in value::text)>0) then raise exception 'Image is still referenced by content or settings. Replace those references first.'; end if;
 update public.media_assets set published=false,archived_at=now() where id=asset;
 return jsonb_build_object('path',item.path,'url',item.url,'stored',item.path not like 'legacy/%');
end $$;
create function public.replace_media(old_asset uuid, new_asset uuid) returns void language plpgsql security definer set search_path='' as $$ declare old_item public.media_assets; new_item public.media_assets; begin
 perform private.require_role(array['owner','content']::public.admin_role[]);
 perform pg_advisory_xact_lock(720003);
 if old_asset=new_asset then raise exception 'Choose a different replacement image'; end if;
 perform 1 from public.media_assets where id in (old_asset,new_asset) order by id for update;
 select * into strict old_item from public.media_assets where id=old_asset;
 select * into strict new_item from public.media_assets where id=new_asset and archived_at is null;
 if old_item.url=new_item.url then raise exception 'Choose a different uploaded file'; end if;
 if exists(select 1 from public.content_entries where position(old_item.url in body::text)>0 or position(old_item.url in metadata::text)>0) or exists(select 1 from public.site_settings where key<>'homepage' and position(old_item.url in value::text)>0) then raise exception 'Resolve embedded text/metadata image references first'; end if;
 update public.content_entries set image_url=new_item.url,updated_at=now() where image_url=old_item.url;
 update public.site_settings set value=jsonb_set(value,'{image}',to_jsonb(new_item.url)),updated_at=now() where key='homepage' and value->>'image'=old_item.url;
 update public.media_assets set published=old_item.published,sort_order=old_item.sort_order where id=new_asset;
 update public.media_assets set published=false,archived_at=now() where id=old_asset;
end $$;
create function private.validate_media_reference() returns trigger language plpgsql security definer set search_path='' as $$ declare target text; begin
 perform pg_advisory_xact_lock(720003);
 if TG_TABLE_NAME='content_entries' then target:=new.image_url; else target:=case when new.key='homepage' then new.value->>'image' else null end; end if;
 if target is not null and exists(select 1 from public.media_assets where url=target and archived_at is not null) then raise exception 'Archived images cannot be referenced'; end if;
 return new;
end $$;
create trigger valid_content_image before insert or update on public.content_entries for each row execute function private.validate_media_reference();
create trigger valid_setting_image before insert or update on public.site_settings for each row execute function private.validate_media_reference();
create function private.validate_media_publication() returns trigger language plpgsql security definer set search_path='' as $$ begin
 if new.archived_at is not null and new.published then raise exception 'Archived images cannot be published'; end if;return new;
end $$;
create trigger valid_media_publication before insert or update on public.media_assets for each row execute function private.validate_media_publication();
revoke execute on function public.archive_media(uuid),public.replace_media(uuid,uuid),private.validate_media_reference(),private.validate_media_publication() from public,anon;
grant execute on function public.archive_media(uuid),public.replace_media(uuid,uuid) to authenticated;
commit;
