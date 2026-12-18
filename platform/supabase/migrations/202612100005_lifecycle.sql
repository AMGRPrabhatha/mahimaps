begin;
create function public.withdraw_quotation(quotation uuid, reason text) returns void language plpgsql security definer set search_path='' as $$ declare q public.quotations; begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 if length(trim(reason))<3 then raise exception 'Reason required'; end if;
 select * into strict q from public.quotations where id=quotation for update;
 if q.status not in ('draft','sent') then raise exception 'Only unaccepted quotations can be withdrawn'; end if;
 update public.quotations set status='superseded' where id=q.id;
 insert into public.internal_notes(request_id,note,actor_id) values(q.request_id,reason,auth.uid());
 perform private.queue_notice(q.customer_id,'withdrawn:'||q.id,'Your quotation has been withdrawn. Our team will contact you with updated arrangements.','/account/quotations');
end $$;
create function public.revise_accepted_quotation(quotation uuid, reason text) returns void language plpgsql security definer set search_path='' as $$ declare q public.quotations; begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 if length(trim(reason))<3 then raise exception 'Reason required'; end if;
 select * into strict q from public.quotations where id=quotation and status='accepted' for update;
 perform 1 from public.trips where id=q.trip_id and status not in ('confirmed','in_progress','completed','cancelled') for update;
 if not found then raise exception 'Confirmed arrangements are locked; contact customer and review cancellation before replanning'; end if;
 update public.quotations set status='superseded' where id=q.id;
 -- Previous immutable snapshot stays in the historical quotation row; new acceptance must be explicit.
 update public.trip_bookings set status='awaiting_acceptance',accepted_snapshot=null where quotation_id=q.id and status='accepted';
 update public.ride_requests set status='trip_proposed' where id=q.request_id;
 insert into public.internal_notes(request_id,note,actor_id) values(q.request_id,reason,auth.uid());
 perform private.queue_notice(q.customer_id,'revision:'||q.id,'A change to your quotation requires your approval. Please wait for a new version from our team.','/account/quotations');
end $$;
create function public.progress_booking(booking uuid, next_status text) returns void language plpgsql security definer set search_path='' as $$ declare b public.trip_bookings; begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 select * into strict b from public.trip_bookings where id=booking for update;
 if not ((b.status='confirmed' and next_status='picked_up') or (b.status='picked_up' and next_status='dropped_off')) then raise exception 'Invalid booking transition'; end if;
 if not exists(select 1 from public.trips where id=b.trip_id and status='in_progress') then raise exception 'Trip must be in progress'; end if;
 update public.trip_bookings set status=next_status where id=b.id;
end $$;
revoke execute on function public.withdraw_quotation(uuid,text),public.revise_accepted_quotation(uuid,text),public.progress_booking(uuid,text) from public,anon;
grant execute on function public.withdraw_quotation(uuid,text),public.revise_accepted_quotation(uuid,text),public.progress_booking(uuid,text) to authenticated;
commit;
