begin;
create function public.claim_notification_channels(channels text[],batch_size int default 20) returns setof public.notification_outbox language sql security definer set search_path='' as $$
 update public.notification_outbox set state='processing',lease_until=now()+interval '2 minutes',lease_token=gen_random_uuid(),attempts=attempts+1 where id in(select id from public.notification_outbox where channel=any(channels) and((state='pending' and available_at<=now())or(state='processing' and lease_until<now())) and attempts<8 order by created_at for update skip locked limit least(greatest(batch_size,0),20)) returning *;
$$;
create function public.finalize_delivery(job uuid,lease uuid,ok boolean,code text) returns void language plpgsql security definer set search_path='' as $$begin
 perform 1 from public.notification_outbox where id=job and lease_token=lease and state='processing' for update;if not found then return;end if;
 perform public.finish_notification(job,lease,ok,code);
 if not ok and(code like 'permanent_%' or code like 'ambiguous_%') then update public.notification_outbox set state='failed',delivery_status=case when code like 'ambiguous_%' then 'needs_review' else 'failed' end where id=job;end if;
 if exists(select 1 from public.notification_outbox where id=job and state='failed') then
 insert into public.notifications(dedupe_key,recipient_id,audience,title,href) select 'delivery-failed:'||job||':'||id,id,'customer','An external notification needs review','/delivery-logs?record='||job from public.admin_profiles where active and role='owner' on conflict(dedupe_key) do nothing;
 end if;
end $$;
alter function public.create_ride_request(jsonb,uuid) rename to create_ride_request_guarded;
revoke execute on function public.create_ride_request_guarded(jsonb,uuid) from public,anon,authenticated;
create function public.create_ride_request(p jsonb,idem uuid) returns public.ride_requests language plpgsql security definer set search_path='' as $$begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501';end if;
 if p->'terms' is distinct from 'true'::jsonb then raise exception 'Booking and privacy terms must be accepted';end if;
 if not exists(select 1 from public.profiles where id=auth.uid() and length(trim(full_name))>0 and(email is not null or phone is not null)) then raise exception 'Complete your verified customer profile first';end if;
 return public.create_ride_request_guarded(p,idem);
end $$;
revoke execute on function public.claim_notification_channels(text[],int),public.finalize_delivery(uuid,uuid,boolean,text),public.create_ride_request(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.claim_notification_channels(text[],int),public.finalize_delivery(uuid,uuid,boolean,text) to service_role;
grant execute on function public.create_ride_request(jsonb,uuid) to authenticated;
commit;
