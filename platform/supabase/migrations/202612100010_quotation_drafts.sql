begin;
create function public.save_quotation_draft(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare r public.ride_requests; b public.trip_bookings; t public.trips; qid uuid; ver int; pickup public.trip_stops; dropoff public.trip_stops; begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 select * into strict r from public.ride_requests where id=(p->>'request_id')::uuid for update;
 select * into strict b from public.trip_bookings where request_id=r.id and status='awaiting_acceptance';
 select * into strict t from public.trips where id=b.trip_id for update;
 if t.status in ('confirmed','in_progress','completed','cancelled') then raise exception 'Trip unavailable'; end if;
 select * into strict pickup from public.trip_stops where booking_id=b.id and kind='pickup';
 select * into strict dropoff from public.trip_stops where booking_id=b.id and kind='dropoff';
 if (p->>'valid_until')::timestamptz<=now() or (p->>'valid_until')::timestamptz>=pickup.arrival_at then raise exception 'Invalid quotation validity'; end if;
 select coalesce(max(version),0)+1 into ver from public.quotations where request_id=r.id;
 update public.quotations set status='superseded' where request_id=r.id and status in ('draft','sent');
 insert into public.quotations(request_id,customer_id,trip_id,version,price_minor,currency,pickup_at,valid_until,snapshot,status)
 values(r.id,r.customer_id,b.trip_id,ver,(p->>'price_minor')::bigint,p->>'currency',pickup.arrival_at,(p->>'valid_until')::timestamptz,jsonb_build_object('pickup_town',r.pickup_town,'pickup_address',r.pickup_address,'destination_town',r.destination_town,'dropoff_address',r.dropoff_address,'pickup_at',pickup.arrival_at,'dropoff_at',dropoff.arrival_at,'passengers',r.adults+r.children,'price_minor',(p->>'price_minor')::bigint,'currency',p->>'currency','included',p->>'included','fees',p->>'fees','terms',p->>'terms','notes',p->>'notes'),'draft') returning id into qid;
 update public.trip_bookings set quotation_id=qid where id=b.id;
 return qid;
end $$;
revoke execute on function public.save_quotation_draft(jsonb) from public,anon;
grant execute on function public.save_quotation_draft(jsonb) to authenticated;
commit;
