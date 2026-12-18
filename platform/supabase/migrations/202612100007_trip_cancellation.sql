begin;
create function public.cancel_trip(trip uuid, reason text) returns void language plpgsql security definer set search_path='' as $$ declare booking_row record; current_status text; begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 if length(trim(reason))<3 then raise exception 'Cancellation reason required'; end if;
 select status into strict current_status from public.trips where id=trip for update;
 if current_status in ('completed','cancelled') then raise exception 'Trip cannot be cancelled'; end if;
 for booking_row in select id from public.trip_bookings where trip_id=trip and status not in ('completed','cancelled','dropped_off') order by id for update loop
 perform public.cancel_booking(booking_row.id,reason,true);
 end loop;
 update public.trips set status='cancelled',needs_review=true,internal_notes=concat_ws(E'\n',internal_notes,'Trip cancellation: '||reason) where id=trip;
end $$;
revoke execute on function public.cancel_trip(uuid,text) from public,anon;
grant execute on function public.cancel_trip(uuid,text) to authenticated;
commit;
