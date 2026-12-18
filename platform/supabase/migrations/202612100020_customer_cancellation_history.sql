begin;
alter function public.customer_bookings() rename to customer_bookings_legacy;
revoke execute on function public.customer_bookings_legacy() from public,anon,authenticated;
create function public.customer_bookings() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(item||jsonb_build_object('cancellation_reason',b.cancellation_reason)),'[]') from jsonb_array_elements(public.customer_bookings_legacy())item join public.trip_bookings b on b.id=(item->>'id')::uuid and b.customer_id=auth.uid();
$$;
revoke execute on function public.customer_bookings() from public,anon;
grant execute on function public.customer_bookings() to authenticated;
commit;
