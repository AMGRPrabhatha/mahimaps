begin;
alter table public.quotations add column sent_at timestamptz;
update public.quotations q set sent_at=q.created_at where q.status in ('sent','accepted','rejected','expired') or exists(select 1 from public.booking_status_history h where h.entity_type='quotations' and h.entity_id=q.id and(h.old_status='sent' or h.new_status='sent'));
create function private.mark_quotation_sent() returns trigger language plpgsql security definer set search_path='' as $$begin if new.status='sent' and new.sent_at is null then new.sent_at:=now();end if;return new;end $$;
create trigger mark_quotation_sent before insert or update on public.quotations for each row execute function private.mark_quotation_sent();
drop policy quotation_scope on public.quotations;
create policy quotation_scope on public.quotations for select using((customer_id=auth.uid() and sent_at is not null)or public.has_role(array['owner','operations','support']::public.admin_role[]));
create or replace function public.publish_quotation(quotation uuid) returns void language plpgsql security definer set search_path='' as $$declare q public.quotations;begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 select * into strict q from public.quotations where id=quotation for update;
 perform 1 from public.trips where id=q.trip_id and status not in ('confirmed','in_progress','completed','cancelled') for update;if not found then raise exception 'Trip unavailable';end if;
 if q.status<>'draft' or q.valid_until<=now() then raise exception 'Draft quotation is unavailable or expired';end if;
 perform 1 from public.trip_bookings where quotation_id=q.id and request_id=q.request_id and trip_id=q.trip_id and status='awaiting_acceptance' for update;if not found then raise exception 'Quotation no longer belongs to an active booking';end if;
 update public.quotations set status='sent' where id=q.id;update public.ride_requests set status='quotation_sent' where id=q.request_id;update public.trips set status='awaiting_customer_confirmations' where id=q.trip_id;
 perform private.queue_notice(q.customer_id,'quote:'||q.id,'Your personalized quotation is ready','/account/quotations');
end $$;
revoke execute on function private.mark_quotation_sent() from public,anon,authenticated;
create or replace function public.customer_history(request_uuid uuid default null) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('entity_type',h.entity_type,'entity_id',h.entity_id,'old_status',h.old_status,'new_status',h.new_status,'created_at',h.created_at) order by h.created_at desc),'[]') from public.booking_status_history h where
 (h.entity_type='ride_requests' and h.entity_id in(select id from public.ride_requests where customer_id=auth.uid() and(request_uuid is null or id=request_uuid))) or
 (h.entity_type='trip_bookings' and h.entity_id in(select id from public.trip_bookings where customer_id=auth.uid() and(request_uuid is null or request_id=request_uuid))) or
 (h.entity_type='quotations' and h.entity_id in(select id from public.quotations where sent_at is not null and customer_id=auth.uid() and(request_uuid is null or request_id=request_uuid)));
$$;

commit;
