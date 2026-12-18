begin;
-- Restrict generic management to named entities and named fields. Critical lifecycles use dedicated RPCs.
create function public.manage_record(entity text, p jsonb, record_uuid uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare allowed text[]; cols text; vals text; result_id uuid; k text; required_roles public.admin_role[]; begin
 case entity
 when 'drivers' then allowed:=array['full_name','phone','whatsapp','base_location','regions','frequent_routes','licence_number','licence_expiry','verified','active','internal_notes']; required_roles:=array['owner','operations']::public.admin_role[];
 when 'vehicles' then allowed:=array['driver_id','category','make_model','registration','passenger_capacity','small_luggage_capacity','large_luggage_capacity','child_seats','accessible','air_conditioning','insurance_expiry','verified','active']; required_roles:=array['owner','operations']::public.admin_role[];
 when 'driver_documents' then allowed:=array['driver_id','path','document_type','expires_on']; required_roles:=array['owner','operations']::public.admin_role[];
 when 'vehicle_documents' then allowed:=array['vehicle_id','path','document_type','expires_on']; required_roles:=array['owner','operations']::public.admin_role[];
 when 'content_entries' then allowed:=array['kind','slug','title','summary','body','image_url','image_alt','category','metadata','status','sort_order','published_at']; required_roles:=array['owner','content']::public.admin_role[];
 when 'media_assets' then allowed:=array['path','url','title','alt','caption','category','published','sort_order','bytes']; required_roles:=array['owner','content']::public.admin_role[];
 when 'contact_enquiries' then allowed:=array['status']; required_roles:=array['owner','operations','support']::public.admin_role[]; if record_uuid is null then raise exception 'Update only'; end if;
 when 'internal_notes' then allowed:=array['request_id','note','actor_id']; required_roles:=array['owner','operations','support']::public.admin_role[]; p:=p||jsonb_build_object('actor_id',auth.uid());
 else raise exception 'Unsupported entity'; end case;
 perform private.require_role(required_roles);
 if jsonb_typeof(p)<>'object' then raise exception 'Object required'; end if;
 for k in select jsonb_object_keys(p) loop if not(k=any(allowed)) then raise exception 'Unsupported field %',k; end if; end loop;
 if entity in ('drivers','vehicles') and record_uuid is not null and exists(select 1 from public.trips where (driver_id=record_uuid or vehicle_id=record_uuid) and status in ('confirmed','in_progress')) then raise exception 'Cannot modify resources on a confirmed or active trip'; end if;
 if entity='content_entries' then
 if p ? 'body' and jsonb_typeof(p->'body')<>'array' then raise exception 'Structured sections required'; end if;
 if (p->>'slug') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Invalid slug'; end if;
 if p->>'status'='published' then p:=p||jsonb_build_object('published_at',now()); end if;
 end if;
 select string_agg(format('%I',key),','),string_agg(format('x.%I',key),',') into cols,vals from jsonb_object_keys(p) key;
 if cols is null then raise exception 'No fields'; end if;
 if record_uuid is null then
 execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1) x returning id',entity,cols,vals,entity) into result_id using p;
 else
 execute format('update public.%I set (%s)=(select %s from jsonb_populate_record(null::public.%I,$1) x) where id=$2 returning id',entity,cols,vals,entity) into result_id using p,record_uuid;
 end if;
 if result_id is null then raise exception 'Record not found'; end if;
 if entity='content_entries' then update public.content_entries set updated_at=now() where content_entries.id=result_id; end if;
 return result_id;
end $$;
create function public.save_setting(setting_key text, setting_value jsonb, is_public boolean) returns void language plpgsql security definer set search_path='' as $$ begin
 perform private.require_role(array['owner','content']::public.admin_role[]);
 if setting_key not in ('brand','contact','social','homepage','driver_community','seo','legal_review','footer') then raise exception 'Unsupported setting'; end if;
 if setting_key='driver_community' and coalesce((setting_value->>'enabled')::boolean,false) and (setting_value->>'url' is null or setting_value->>'url' !~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]+$') then raise exception 'Approved HTTPS WhatsApp invite URL required'; end if;
 if setting_key='legal_review' then perform private.require_role(array['owner']::public.admin_role[]); end if;
 insert into public.site_settings(key,value,public) values(setting_key,setting_value,is_public) on conflict(key) do update set value=excluded.value,public=excluded.public,updated_at=now();
end $$;
create function public.save_finances(trip uuid, p jsonb) returns void language plpgsql security definer set search_path='' as $$ begin
 perform private.require_role(array['owner','finance']::public.admin_role[]);
 perform 1 from public.trips where id=trip for update;
 if not found then raise exception 'Trip unavailable'; end if;
 if exists(select 1 from public.quotations where trip_id=trip and status='accepted' and currency<>p->>'currency') then raise exception 'Currency mismatch'; end if;
 if (p->>'driver_cost_minor')::bigint<(select coalesce(sum(amount_minor),0) from public.driver_payouts where trip_id=trip) then raise exception 'Driver cost below recorded payouts'; end if;
 insert into public.trip_finances(trip_id,currency,driver_cost_minor,other_cost_minor,commission_method,commission_value) values(trip,p->>'currency',(p->>'driver_cost_minor')::bigint,(p->>'other_cost_minor')::bigint,p->>'commission_method',(p->>'commission_value')::numeric) on conflict(trip_id) do update set currency=excluded.currency,driver_cost_minor=excluded.driver_cost_minor,other_cost_minor=excluded.other_cost_minor,commission_method=excluded.commission_method,commission_value=excluded.commission_value;
end $$;
create function public.set_admin_role(target uuid, new_role public.admin_role, enabled boolean) returns void language plpgsql security definer set search_path='' as $$ begin
 perform private.require_role(array['owner']::public.admin_role[]);
 -- Serialize owner changes so concurrent demotions cannot remove all owners.
 perform pg_advisory_xact_lock(720001);
 if target=auth.uid() and (new_role<>'owner' or not enabled) then raise exception 'Cannot demote your own owner account'; end if;
 insert into public.admin_profiles(id,role,active,invited_by) values(target,new_role,enabled,auth.uid()) on conflict(id) do update set role=excluded.role,active=excluded.active;
end $$;
create function public.financial_report() returns jsonb language plpgsql stable security definer set search_path='' as $$ declare result jsonb; begin
 perform private.require_role(array['owner','finance']::public.admin_role[]);
 select coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('estimated_margin_minor',r.expected_revenue_minor-r.driver_cost_minor-r.other_cost_minor,'collected_less_total_cost_minor',r.collected_minor-r.driver_cost_minor-r.other_cost_minor,'outstanding_minor',greatest(0,r.expected_revenue_minor-r.collected_minor),'driver_obligation_minor',r.driver_cost_minor-r.paid_to_driver_minor,'target_commission_minor',case r.commission_method when 'fixed' then round(r.commission_value)::bigint when 'percentage' then round((r.driver_cost_minor+r.other_cost_minor)::numeric*r.commission_value/100)::bigint else null end)),'[]') into result from (
 select t.id,t.reference,t.status,f.currency,f.driver_cost_minor,f.other_cost_minor,f.commission_method,f.commission_value,
 (select coalesce(sum((b.accepted_snapshot->>'price_minor')::bigint),0) from public.trip_bookings b where b.trip_id=t.id and b.status<>'cancelled') expected_revenue_minor,
 (select coalesce(sum(case p.kind when 'refund' then -p.amount_minor else p.amount_minor end),0) from public.payments p join public.trip_bookings b on b.id=p.booking_id where b.trip_id=t.id) collected_minor,
 (select coalesce(sum(amount_minor),0) from public.driver_payouts where trip_id=t.id) paid_to_driver_minor
 from public.trips t join public.trip_finances f on f.trip_id=t.id) r;
 return result;
end $$;
revoke execute on function public.manage_record(text,jsonb,uuid),public.save_setting(text,jsonb,boolean),public.save_finances(uuid,jsonb),public.set_admin_role(uuid,public.admin_role,boolean),public.financial_report() from public,anon;
grant execute on function public.manage_record(text,jsonb,uuid),public.save_setting(text,jsonb,boolean),public.save_finances(uuid,jsonb),public.set_admin_role(uuid,public.admin_role,boolean),public.financial_report() to authenticated;
commit;
