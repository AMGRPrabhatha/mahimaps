begin;
alter table public.media_assets add column variants jsonb not null default '{}';
alter table public.notification_outbox add column channel text not null default 'email' check(channel in ('email','sms'));
alter table public.notification_outbox add column provider_reference text;
alter table public.notification_outbox add column delivery_status text;
alter table public.profiles add column data_access_requested_at timestamptz;
create index notification_reads_user on public.notification_reads(user_id,notification_id);
create index outbox_provider_reference on public.notification_outbox(provider_reference) where provider_reference is not null;
create or replace function public.unread_notification_count() returns bigint language sql stable security definer set search_path='' as $$
 select count(*) from public.notifications n where (n.recipient_id=auth.uid() or(n.audience='operations' and public.has_role(array['owner','operations','support']::public.admin_role[]))) and not exists(select 1 from public.notification_reads r where r.notification_id=n.id and r.user_id=auth.uid());
$$;
create function public.retry_notification(job uuid) returns void language plpgsql security definer set search_path='' as $$ begin
 perform private.require_role(array['owner']::public.admin_role[]);
 update public.notification_outbox set state='pending',attempts=0,available_at=now(),lease_until=null,lease_token=null where id=job and state='failed';if not found then raise exception 'Only failed deliveries can be retried';end if;
 insert into public.audit_logs(actor_id,action,table_name,record_id) values(auth.uid(),'retry_notification','notification_outbox',job::text);
end $$;
create function public.record_delivery(job uuid, lease uuid, reference text, status text) returns void language plpgsql security definer set search_path='' as $$ begin
 update public.notification_outbox set provider_reference=reference,delivery_status=status where id=job and lease_token=lease and state='processing';
end $$;
create function public.sms_delivery_callback(reference text, status text) returns void language plpgsql security definer set search_path='' as $$ begin
 if status not in ('accepted','queued','sending','sent','delivered','undelivered','failed') then raise exception 'Invalid delivery status';end if;
 update public.notification_outbox set delivery_status=status where provider_reference=reference and channel='sms' and (delivery_status not in ('delivered','failed','undelivered') or delivery_status is null);
end $$;
create or replace function private.queue_notice(customer uuid,dedupe text,title text,href text) returns void language plpgsql security definer set search_path='' as $$ declare p public.profiles;target text; medium text;begin
 select * into p from public.profiles where id=customer;
 insert into public.notifications(dedupe_key,recipient_id,audience,title,href) values(dedupe,customer,'customer',title,href) on conflict(dedupe_key) do nothing;
 if p.notification_method='sms' and p.phone is not null or p.email is null then target:=p.phone;medium:='sms';else target:=p.email;medium:='email';end if;
 if target is not null then insert into public.notification_outbox(dedupe_key,recipient,template,payload,channel) values(dedupe,target,'customer',jsonb_build_object('title',title,'href',href),medium) on conflict(dedupe_key) do nothing;end if;
end $$;
create function public.request_data_access() returns void language plpgsql security definer set search_path='' as $$begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501';end if;
 update public.profiles set data_access_requested_at=now() where id=auth.uid();
 insert into public.notifications(audience,title,href) values('operations','Customer data access review requested','/customers');
end $$;
create function public.customer_history(request_uuid uuid default null) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('entity_type',h.entity_type,'entity_id',h.entity_id,'old_status',h.old_status,'new_status',h.new_status,'created_at',h.created_at) order by h.created_at desc),'[]') from public.booking_status_history h where
 (h.entity_type='ride_requests' and h.entity_id in(select id from public.ride_requests where customer_id=auth.uid() and(request_uuid is null or id=request_uuid))) or
 (h.entity_type='trip_bookings' and h.entity_id in(select id from public.trip_bookings where customer_id=auth.uid() and(request_uuid is null or request_id=request_uuid))) or
 (h.entity_type='quotations' and h.entity_id in(select id from public.quotations where customer_id=auth.uid() and(request_uuid is null or request_id=request_uuid)));
$$;
-- Customers must never see an unsent quotation, including through direct PostgREST reads.
drop policy own_read on public.quotations;
create policy quotation_scope on public.quotations for select using((customer_id=auth.uid() and status<>'draft') or public.has_role(array['owner','operations','support']::public.admin_role[]));
create function public.publish_quotation(quotation uuid) returns void language plpgsql security definer set search_path='' as $$declare q public.quotations;begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 select * into strict q from public.quotations where id=quotation for update;
 perform 1 from public.trips where id=q.trip_id and status not in ('confirmed','in_progress','completed','cancelled') for update;if not found then raise exception 'Trip unavailable';end if;
 if q.status<>'draft' or q.valid_until<=now() then raise exception 'Draft quotation is unavailable or expired';end if;
 update public.quotations set status='sent' where id=q.id;
 update public.ride_requests set status='quotation_sent' where id=q.request_id;
 update public.trips set status='awaiting_customer_confirmations' where id=q.trip_id;
 perform private.queue_notice(q.customer_id,'quote:'||q.id,'Your personalized quotation is ready','/account/quotations');
end $$;
create function public.record_media_variants(asset uuid, p jsonb) returns void language plpgsql security definer set search_path='' as $$ begin
 perform private.require_role(array['owner','content']::public.admin_role[]);
 if jsonb_typeof(p)<>'object' then raise exception 'Variants must be an object';end if;
 update public.media_assets set variants=p where id=asset;if not found then raise exception 'Media unavailable';end if;
end $$;
revoke execute on function public.unread_notification_count(),public.retry_notification(uuid),public.record_delivery(uuid,uuid,text,text),public.sms_delivery_callback(text,text),public.request_data_access(),public.customer_history(uuid),public.publish_quotation(uuid),public.record_media_variants(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.unread_notification_count(),public.retry_notification(uuid),public.request_data_access(),public.customer_history(uuid),public.publish_quotation(uuid),public.record_media_variants(uuid,jsonb) to authenticated;
grant execute on function public.record_delivery(uuid,uuid,text,text),public.sms_delivery_callback(text,text) to service_role;
commit;
