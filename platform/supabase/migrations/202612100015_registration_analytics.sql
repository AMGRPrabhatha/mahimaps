begin;
alter table public.profiles add column registration_event_claimed_at timestamptz;
update public.profiles set registration_event_claimed_at=created_at;
create function public.claim_registration_event() returns boolean language plpgsql security definer set search_path='' as $$declare changed int;begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501';end if;
 update public.profiles set registration_event_claimed_at=now() where id=auth.uid() and registration_event_claimed_at is null;get diagnostics changed=row_count;return changed=1;
end $$;
revoke execute on function public.claim_registration_event() from public,anon;
grant execute on function public.claim_registration_event() to authenticated;
commit;
