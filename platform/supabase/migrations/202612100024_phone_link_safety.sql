begin;
create or replace function private.bootstrap_profile() returns trigger language plpgsql security definer set search_path='' as $$declare normalized_phone text;begin
 normalized_phone:=nullif(new.phone,'');if normalized_phone is not null and normalized_phone !~ '^\+' then normalized_phone:='+'||normalized_phone;end if;
 insert into public.profiles(id,email,phone) values(new.id,nullif(new.email,''),normalized_phone) on conflict(id) do nothing;return new;
end $$;
create or replace function private.sync_verified_profile() returns trigger language plpgsql security definer set search_path='' as $$declare normalized_phone text;begin
 normalized_phone:=nullif(new.phone,'');if normalized_phone is not null and normalized_phone !~ '^\+' then normalized_phone:='+'||normalized_phone;end if;
 update public.profiles set email=nullif(new.email,''),phone=normalized_phone where id=new.id;return new;
end $$;
create table private.identity_link_reservations(phone_digest text primary key,customer_id uuid not null references auth.users on delete cascade,expires_at timestamptz not null);
create function public.begin_phone_link(number text) returns void language plpgsql security definer set search_path='' as $$declare digest text;reserved uuid;begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501';end if;
 if number !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'International phone number required';end if;
 digest:=encode(sha256(convert_to(number,'UTF8')),'hex');perform pg_advisory_xact_lock(hashtextextended(digest,0));
 if exists(select 1 from auth.users u where u.id<>auth.uid() and(replace(coalesce(u.phone,''),'+','')=replace(number,'+','')or replace(coalesce(to_jsonb(u)->>'phone_change',''),'+','')=replace(number,'+',''))) then raise exception 'This contact has an existing or pending identity. Contact support for verified recovery.';end if;
 select customer_id into reserved from private.identity_link_reservations where phone_digest=digest and expires_at>now();if found and reserved<>auth.uid() then raise exception 'This phone verification is already pending';end if;
 insert into private.identity_link_reservations(phone_digest,customer_id,expires_at) values(digest,auth.uid(),now()+interval '15 minutes') on conflict(phone_digest) do update set customer_id=excluded.customer_id,expires_at=excluded.expires_at;
end $$;
create function public.verify_phone_link_reservation(number text) returns void language plpgsql stable security definer set search_path='' as $$begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501';end if;
 if not exists(select 1 from private.identity_link_reservations where phone_digest=encode(sha256(convert_to(number,'UTF8')),'hex') and customer_id=auth.uid() and expires_at>now()) then raise exception 'Start a new verified phone-link request';end if;
 if exists(select 1 from auth.users u where u.id<>auth.uid() and(replace(coalesce(u.phone,''),'+','')=replace(number,'+','')or replace(coalesce(to_jsonb(u)->>'phone_change',''),'+','')=replace(number,'+',''))) then raise exception 'Ambiguous pending verification. Contact support before retrying.';end if;
end $$;
revoke all on private.identity_link_reservations from public,anon,authenticated;
revoke execute on function public.begin_phone_link(text),public.verify_phone_link_reservation(text) from public,anon;
grant execute on function public.begin_phone_link(text),public.verify_phone_link_reservation(text) to authenticated;
commit;
