begin;
alter table public.ride_requests add constraint bounded_request_text check(length(pickup_town) between 1 and 100 and length(destination_town) between 1 and 100 and length(pickup_address) between 1 and 300 and length(dropoff_address) between 1 and 300 and length(notes)<=2000 and length(accessibility)<=1000 and terms_version='2026-12-v1');
alter table public.ride_requests add constraint approved_time_window check(not flexible or (earliest_time<=pickup_time and pickup_time<=latest_time));
alter table public.ride_requests add constraint different_towns check(lower(pickup_town)<>lower(destination_town));
alter table public.content_entries add constraint bounded_content check(length(title) between 1 and 250 and length(summary)<=15000 and jsonb_typeof(body)='array');
alter table public.drivers add constraint valid_driver_phone check(phone ~ '^\+[1-9][0-9]{6,14}$');
create function public.schedule_notifications() returns void language plpgsql security definer set search_path='' as $$ declare b record; q record; begin
 for b in select b.id,b.customer_id,t.departure_at from public.trip_bookings b join public.trips t on t.id=b.trip_id where b.status='confirmed' and t.status='confirmed' and t.departure_at>now() and t.departure_at<=now()+interval '24 hours' loop
 if not exists(select 1 from public.notification_outbox where dedupe_key='reminder:'||b.id) then perform private.queue_notice(b.customer_id,'reminder:'||b.id,'Your journey is coming up. Please review your confirmed pickup details.','/account/bookings'); end if;
 end loop;
 for q in select id from public.quotations where status='sent' and valid_until<=now() for update skip locked loop update public.quotations set status='expired' where id=q.id; end loop;
 update public.notification_outbox set state='failed',lease_until=null,lease_token=null where state='processing' and attempts>=8 and lease_until<now();
 delete from private.rate_limits where reset_at<now()-interval '1 day';
end $$;
revoke execute on function public.schedule_notifications() from public,anon,authenticated;
grant execute on function public.schedule_notifications() to service_role;
-- Finance evidence and driver documents must not be readable by support personnel.
drop policy operations_read on public.driver_documents;
drop policy operations_read on public.vehicle_documents;
create policy documents_operations on public.driver_documents for select using(public.has_role(array['owner','operations']::public.admin_role[]));
create policy documents_operations on public.vehicle_documents for select using(public.has_role(array['owner','operations']::public.admin_role[]));
commit;
