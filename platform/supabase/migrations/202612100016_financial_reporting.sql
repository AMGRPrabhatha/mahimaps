begin;
alter table public.quotations add constraint safe_customer_price check(price_minor<=9007199254740991);
alter table public.payments add constraint safe_payment_amount check(amount_minor<=9007199254740991);
alter table public.trip_finances add constraint safe_trip_costs check(driver_cost_minor<=9007199254740991 and other_cost_minor<=9007199254740991);
alter function public.financial_report() rename to financial_report_legacy;
revoke execute on function public.financial_report_legacy() from public,anon,authenticated;
create function public.financial_report(start_date date default null,end_date date default null) returns jsonb language plpgsql stable security definer set search_path='' as $$declare result jsonb;begin
 perform private.require_role(array['owner','finance']::public.admin_role[]);
 if start_date>end_date then raise exception 'Invalid date range';end if;
 select coalesce(jsonb_agg(item||jsonb_build_object('margin_percentage',case when(item->>'expected_revenue_minor')::numeric>0 then round((item->>'estimated_margin_minor')::numeric/(item->>'expected_revenue_minor')::numeric*100,2)else null end,'realized_margin_minor',case when item->>'status'='completed' then item->>'collected_less_total_cost_minor' else null end)),'[]') into result from jsonb_array_elements(public.financial_report_legacy())item where exists(select 1 from public.trips t where t.id=(item->>'id')::uuid and(start_date is null or(t.departure_at at time zone 'Asia/Colombo')::date>=start_date) and(end_date is null or(t.departure_at at time zone 'Asia/Colombo')::date<=end_date));return result;
end $$;
create function public.customer_payment_summary() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('booking_id',id,'outstanding_minor',greatest(0,price-net)::text,'collected_minor',net::text,'refunded_minor',refunded::text,'status',case when refunded>0 and net=0 then 'refunded' when refunded>0 then 'partially_refunded' when net=0 then 'unpaid' when net<price then 'partially_paid' else 'paid' end)),'[]') from(select b.id,coalesce((b.accepted_snapshot->>'price_minor')::bigint,0) price,coalesce(sum(case p.kind when 'refund' then -p.amount_minor else p.amount_minor end),0) net,coalesce(sum(p.amount_minor)filter(where p.kind='refund'),0) refunded from public.trip_bookings b left join public.payments p on p.booking_id=b.id where b.customer_id=auth.uid() group by b.id)x;
$$;
revoke execute on function public.financial_report(date,date),public.customer_payment_summary() from public,anon;
grant execute on function public.financial_report(date,date),public.customer_payment_summary() to authenticated;
commit;
