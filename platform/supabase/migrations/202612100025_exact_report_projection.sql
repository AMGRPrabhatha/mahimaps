begin;
-- JSON numbers can lose precision in JavaScript even when PostgreSQL sums are exact.
create function private.money_json(value jsonb) returns jsonb language plpgsql immutable set search_path='' as $$declare result jsonb;entry record;begin
 if jsonb_typeof(value)='array' then select coalesce(jsonb_agg(private.money_json(v)),'[]') into result from jsonb_array_elements(value)v;return result;end if;
 if jsonb_typeof(value)='object' then result:='{}';for entry in select key,val from jsonb_each(value)as e(key,val) loop result:=result||jsonb_build_object(entry.key,case when entry.key like '%\_minor' escape '\' and jsonb_typeof(entry.val)='number' then to_jsonb(entry.val#>>'{}') else private.money_json(entry.val) end);end loop;return result;end if;
 return value;
end $$;
alter function public.financial_report(date,date) rename to financial_report_projection_base;
revoke execute on function public.financial_report_projection_base(date,date) from public,anon,authenticated;
create function public.financial_report(start_date date default null,end_date date default null) returns jsonb language sql stable security definer set search_path='' as $$
 select private.money_json(coalesce(jsonb_agg(item||jsonb_build_object('departure_at',t.departure_at)),'[]')) from jsonb_array_elements(public.financial_report_projection_base(start_date,end_date))item join public.trips t on t.id=(item->>'id')::uuid;
$$;
alter function public.dashboard_analytics(date,date) rename to dashboard_analytics_projection_base;
revoke execute on function public.dashboard_analytics_projection_base(date,date) from public,anon,authenticated;
create function public.dashboard_analytics(start_date date default null,end_date date default null) returns jsonb language sql stable security definer set search_path='' as $$select private.money_json(public.dashboard_analytics_projection_base(start_date,end_date))$$;
revoke execute on function private.money_json(jsonb),public.financial_report(date,date),public.dashboard_analytics(date,date) from public,anon;
grant execute on function public.financial_report(date,date),public.dashboard_analytics(date,date) to authenticated;
commit;
