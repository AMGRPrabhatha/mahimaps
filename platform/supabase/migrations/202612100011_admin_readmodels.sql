begin;
create function public.admin_options(kind text, query text default '', selected uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$declare result jsonb;begin
 if kind in ('trips','bookings') then perform private.require_role(array['owner','operations','finance']::public.admin_role[]);
 elsif kind in ('media','tours','destinations','services') then perform private.require_role(array['owner','content']::public.admin_role[]);
 else perform private.require_role(array['owner','operations']::public.admin_role[]);end if;
 case kind
 when 'trips' then select coalesce(jsonb_agg(x),'[]') into result from(select id,reference||' · '||departure_at::date||' · '||status as label from public.trips where id=selected or reference ilike '%'||left(query,100)||'%' order by(id=selected) desc nulls last,departure_at desc limit 60)x;
 when 'bookings' then select coalesce(jsonb_agg(x),'[]') into result from(select b.id,b.reference||' · '||r.pickup_town||' to '||r.destination_town||' · '||b.status as label from public.trip_bookings b join public.ride_requests r on r.id=b.request_id where b.id=selected or b.reference ilike '%'||left(query,100)||'%' order by(b.id=selected) desc nulls last,b.created_at desc limit 60)x;
 when 'requests' then select coalesce(jsonb_agg(x),'[]') into result from(select r.id,r.reference||' · '||r.pickup_town||' to '||r.destination_town||' · '||r.travel_date as label from public.ride_requests r where r.id=selected or r.status not in ('cancelled','completed','rejected','expired') and(r.reference||' '||r.pickup_town||' '||r.destination_town) ilike '%'||left(query,100)||'%' order by(r.id=selected) desc nulls last,r.travel_date limit 60)x;
 when 'drivers' then select coalesce(jsonb_agg(x),'[]') into result from(select id,full_name||' · '||coalesce(base_location,'')||case when verified then ' · verified' else ' · unverified' end as label from public.drivers where id=selected or active and full_name ilike '%'||left(query,100)||'%' order by(id=selected) desc nulls last,full_name limit 60)x;
 when 'media' then select coalesce(jsonb_agg(x),'[]') into result from(select id,title as label,url,alt from public.media_assets where archived_at is null and(id=selected or title ilike '%'||left(query,100)||'%') order by(id=selected) desc nulls last,title limit 60)x;
 when 'tours','destinations','services' then select coalesce(jsonb_agg(x),'[]') into result from(select id,title as label,slug from public.content_entries where content_entries.kind=case admin_options.kind when 'tours' then 'tour' when 'destinations' then 'destination' else 'service' end and status<>'archived' and(id=selected or title ilike '%'||left(query,100)||'%') order by(id=selected) desc nulls last,title limit 60)x;
 else raise exception 'Unsupported selector';end case;return result;
end $$;
create function public.dashboard_analytics(start_date date default null,end_date date default null) returns jsonb language plpgsql stable security definer set search_path='' as $$declare result jsonb;fin jsonb:='[]';begin
 perform private.require_role(array['owner','operations','support','content','finance']::public.admin_role[]);
 if start_date>end_date then raise exception 'Invalid date range';end if;
 if public.has_role(array['owner','finance']::public.admin_role[]) then
 select coalesce(jsonb_agg(x),'[]') into fin from(select currency,sum(expected_revenue_minor) expected_revenue_minor,sum(collected_minor) collected_minor,sum(outstanding_minor) outstanding_minor,sum(driver_obligation_minor) driver_obligation_minor,sum(estimated_margin_minor) estimated_margin_minor,sum(case when status='completed' then collected_less_total_cost_minor else 0 end) realized_margin_minor from jsonb_to_recordset(public.financial_report()) as r(id uuid,reference text,status text,currency text,expected_revenue_minor bigint,collected_minor bigint,outstanding_minor bigint,driver_obligation_minor bigint,estimated_margin_minor bigint,collected_less_total_cost_minor bigint) where exists(select 1 from public.trips t where t.id=r.id and(start_date is null or(t.departure_at at time zone 'Asia/Colombo')::date>=start_date) and(end_date is null or(t.departure_at at time zone 'Asia/Colombo')::date<=end_date)) group by currency)x;
 end if;
 result:=jsonb_build_object('finances',fin,'metrics',jsonb_build_object(
 'new_requests',(select count(*) from public.ride_requests where status='submitted' and(start_date is null or created_at>=(start_date::timestamp at time zone 'Asia/Colombo')) and(end_date is null or created_at<((end_date+1)::timestamp at time zone 'Asia/Colombo'))),
 'pending_requests',(select count(*) from public.ride_requests where status in ('submitted','under_review','finding_driver','trip_proposed') and(start_date is null or travel_date>=start_date) and(end_date is null or travel_date<=end_date)),
 'under_review',(select count(*) from public.ride_requests where status='under_review' and(start_date is null or travel_date>=start_date) and(end_date is null or travel_date<=end_date)),
 'awaiting_quotations',(select count(*) from public.quotations where status='sent' and valid_until>now() and(start_date is null or pickup_at>=(start_date::timestamp at time zone 'Asia/Colombo')) and(end_date is null or pickup_at<((end_date+1)::timestamp at time zone 'Asia/Colombo'))),
 'confirmed_bookings',(select count(*) from public.trip_bookings b join public.trips t on t.id=b.trip_id where b.status='confirmed' and(start_date is null or(t.departure_at at time zone 'Asia/Colombo')::date>=start_date) and(end_date is null or(t.departure_at at time zone 'Asia/Colombo')::date<=end_date)),
 'upcoming_trips',(select count(*) from public.trips where departure_at>now() and status='confirmed' and(start_date is null or(departure_at at time zone 'Asia/Colombo')::date>=start_date) and(end_date is null or(departure_at at time zone 'Asia/Colombo')::date<=end_date)),
 'active_shared_trips',(select count(*) from public.trips where kind='shared' and status='in_progress'),
 'completed_trips',(select count(*) from public.trips where status='completed' and(start_date is null or(arrival_at at time zone 'Asia/Colombo')::date>=start_date) and(end_date is null or(arrival_at at time zone 'Asia/Colombo')::date<=end_date)),
 'cancelled_bookings',(select count(*) from public.trip_bookings where status='cancelled' and(start_date is null or cancellation_requested_at>=(start_date::timestamp at time zone 'Asia/Colombo')) and(end_date is null or cancellation_requested_at<((end_date+1)::timestamp at time zone 'Asia/Colombo'))),
 'customers',(select count(*) from public.profiles where(start_date is null or created_at>=(start_date::timestamp at time zone 'Asia/Colombo')) and(end_date is null or created_at<((end_date+1)::timestamp at time zone 'Asia/Colombo'))),
 'verified_drivers',(select count(*) from public.drivers where verified and active and licence_expiry>=current_date)));
 if not public.has_role(array['owner','operations','support']::public.admin_role[]) then result:=jsonb_build_object('finances',fin);end if;
 return result;
end $$;
revoke execute on function public.admin_options(text,text,uuid),public.dashboard_analytics(date,date) from public,anon;
grant execute on function public.admin_options(text,text,uuid),public.dashboard_analytics(date,date) to authenticated;
commit;
