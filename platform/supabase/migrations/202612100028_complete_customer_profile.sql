begin;

-- The caller supplies only a name. OTP confirms the contact on auth.users;
-- the existing profile and all verified contact/settings columns stay intact.
create function public.complete_customer_profile(p_full_name text) returns void
language plpgsql security definer set search_path='' as $$
declare
 customer uuid := auth.uid();
 -- Same trim characters as ECMAScript String.trim(); preserve words and script characters.
 edge_spaces constant text := U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
 name_value text := btrim(coalesce(p_full_name,''),edge_spaces);
begin
 if customer is null or not exists (
  select 1 from auth.users as account
  where account.id=customer and (
   (nullif(account.email,'') is not null and account.email_confirmed_at is not null) or
   (nullif(account.phone,'') is not null and account.phone_confirmed_at is not null)
  )
 ) then
  raise exception 'Verify your email or phone before completing your profile.' using errcode='42501';
 end if;
 if char_length(name_value) not between 1 and 150 or name_value ~ '[[:cntrl:]]'
    or position(U&'\2028' in name_value)>0 or position(U&'\2029' in name_value)>0 then
  raise exception 'Enter your full name on one line (150 characters maximum).' using errcode='22023';
 end if;

 update public.profiles as profile set full_name=name_value
 where profile.id=customer and (profile.email is not null or profile.phone is not null)
   and btrim(profile.full_name,edge_spaces)='';

 -- A saved name is not overwritten by a repeated/concurrent onboarding submit.
 if not found and not exists (
  select 1 from public.profiles as profile
  where profile.id=customer and (profile.email is not null or profile.phone is not null)
    and btrim(profile.full_name,edge_spaces)<>''
 ) then
  raise exception 'Your verified profile is not available.' using errcode='42501';
 end if;
end $$;

revoke all on function public.complete_customer_profile(text) from public, anon, authenticated, service_role;
grant execute on function public.complete_customer_profile(text) to authenticated;

commit;
