begin;
create function public.reopen_trip_for_revision(trip uuid,reason text) returns void language plpgsql security definer set search_path='' as $$declare booking_row record;begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 if length(trim(reason))<3 then raise exception 'Revision reason required';end if;
 perform 1 from public.trips where id=trip and status='confirmed' for update;if not found then raise exception 'Only a confirmed trip that has not started may be reopened';end if;
 perform 1 from public.trip_bookings where trip_id=trip order by id for update;
 if exists(select 1 from public.trip_bookings where trip_id=trip and status not in('confirmed','cancelled')) then raise exception 'Trip already has passenger progress or pending arrangements';end if;
 update public.trips set status='planning',needs_review=true,internal_notes=concat_ws(E'\n',internal_notes,'Confirmation reopened for explicit customer approval: '||reason) where id=trip;
 for booking_row in select * from public.trip_bookings where trip_id=trip and status='confirmed' loop
 update public.quotations set status='superseded' where id=booking_row.quotation_id;
 update public.trip_bookings set status='awaiting_acceptance',accepted_snapshot=null where id=booking_row.id;
 update public.ride_requests set status='trip_proposed' where id=booking_row.request_id;
 insert into public.internal_notes(request_id,note,actor_id) values(booking_row.request_id,reason,auth.uid());
 perform private.queue_notice(booking_row.customer_id,'reopen:'||booking_row.id||':'||booking_row.quotation_id,'Your confirmed journey is under review. Revised arrangements require your approval and a new confirmation. Please review updates before travelling.','/account/quotations');
 end loop;
end $$;
revoke execute on function public.reopen_trip_for_revision(uuid,text) from public,anon;
grant execute on function public.reopen_trip_for_revision(uuid,text) to authenticated;
commit;
