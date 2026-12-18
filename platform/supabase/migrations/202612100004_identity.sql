begin;
create function private.sync_verified_profile() returns trigger language plpgsql security definer set search_path='' as $$ begin
 update public.profiles set email=new.email,phone=nullif(new.phone,'') where id=new.id;
 return new;
end $$;
create trigger auth_profile_sync after update of email,phone on auth.users for each row execute function private.sync_verified_profile();
revoke execute on function private.sync_verified_profile() from public,anon,authenticated;
commit;
