begin;

alter table public.contact_enquiries add column idempotency_key uuid unique;
alter table public.notification_outbox add column first_intake_email_attempt_at timestamptz;
create index outbox_intake_email_pending on public.notification_outbox(created_at, available_at)
where channel='email' and template in ('intake_operations_email','intake_traveller_email')
 and state in ('pending','processing');

-- Enqueue immutable snapshots in the same transaction as the new, visible request.
-- Only the operations row contains customer and journey details.
create function private.queue_intake_emails(kind text, record_id uuid, intake_ref text, customer_email text, ops_details jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 prefix text := case when kind='contact' then 'enquiry-ops:' else 'operations:' end;
 receipt_prefix text := case when kind='contact' then 'enquiry:' else 'request:' end;
begin
 if kind not in ('shared_taxi','private_transfer','contact') then
  raise exception 'Unsupported intake mail type';
 end if;
 insert into public.notification_outbox(dedupe_key,recipient,template,payload,channel)
 values(prefix||record_id,'@operations','intake_operations_email',
  jsonb_build_object('kind',kind,'reference',intake_ref,'record_id',record_id,'details',ops_details),'email')
 on conflict(dedupe_key) do nothing;
 if nullif(btrim(customer_email),'') is not null then
  insert into public.notification_outbox(dedupe_key,recipient,template,payload,channel)
  values(receipt_prefix||record_id,customer_email,'intake_traveller_email',
   jsonb_build_object('kind',kind,'reference',intake_ref),'email')
  on conflict(dedupe_key) do nothing;
 end if;
end $$;
revoke all on function private.queue_intake_emails(text,uuid,text,text,jsonb) from public, anon, authenticated, service_role;

create or replace function public.create_ride_request_guarded(p jsonb, idem uuid) returns public.ride_requests language plpgsql security definer set search_path='' as $$ declare r public.ride_requests; profile public.profiles; verified_email text; request_category text; begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.profiles where id=auth.uid() for update;
 select * into r from public.ride_requests where customer_id=auth.uid() and idempotency_key=idem; if found then return r; end if;
 if (p->>'travel_date')::date<(now() at time zone 'Asia/Colombo')::date or ((p->>'travel_date')::date+(p->>'pickup_time')::time) at time zone 'Asia/Colombo' <= now() then raise exception 'Pickup must be in the future'; end if;
 if (select count(*) from public.ride_requests where customer_id=auth.uid() and created_at>now()-interval '1 hour')>=10 then raise exception 'Request limit reached' using errcode='P0001'; end if;
 insert into public.ride_requests(customer_id,idempotency_key,kind,pickup_town,pickup_address,destination_town,dropoff_address,travel_date,pickup_time,flexible,earliest_time,latest_time,adults,children,small_luggage,large_luggage,child_seats,accessibility,notes,shared_consent,terms_version)
 values(auth.uid(),idem,p->>'kind',p->>'pickup_town',p->>'pickup_address',p->>'destination_town',p->>'dropoff_address',(p->>'travel_date')::date,(p->>'pickup_time')::time,(p->>'flexible')::boolean,nullif(p->>'earliest_time','')::time,nullif(p->>'latest_time','')::time,(p->>'adults')::int,(p->>'children')::int,(p->>'small_luggage')::int,(p->>'large_luggage')::int,(p->>'child_seats')::int,coalesce(p->>'accessibility',''),coalesce(p->>'notes',''),(p->>'shared_consent')::boolean,p->>'terms_version') returning * into r;
 insert into public.notifications(audience,title,href) values('operations','New ride request '||r.reference,'/ride-requests?record='||r.id);
 select * into profile from public.profiles where id=r.customer_id;
 select account.email into verified_email from auth.users as account
 where account.id=r.customer_id and account.email_confirmed_at is not null;
 request_category := case when r.kind='shared' then 'shared_taxi' else 'private_transfer' end;

 insert into public.notifications(dedupe_key,recipient_id,audience,title,href)
 values('request:'||r.id,r.customer_id,'customer','We received your ride request '||r.reference||'. This is not a booking confirmation.','/account/requests')
 on conflict(dedupe_key) do nothing;

 perform private.queue_intake_emails(request_category,r.id,r.reference,verified_email,jsonb_build_object(
  'journey_kind',r.kind,'name',profile.full_name,'email',verified_email,'phone',profile.phone,
  'pickup_town',r.pickup_town,'pickup_address',r.pickup_address,
  'destination_town',r.destination_town,'dropoff_address',r.dropoff_address,
  'travel_date',r.travel_date,'pickup_time',r.pickup_time,'flexible',r.flexible,
  'earliest_time',r.earliest_time,'latest_time',r.latest_time,
  'adults',r.adults,'children',r.children,'small_luggage',r.small_luggage,'large_luggage',r.large_luggage,
  'child_seats',r.child_seats,'accessibility',r.accessibility,'notes',r.notes,'shared_consent',r.shared_consent
 ));

 -- Keep the pre-existing optional SMS notification for the existing SMS worker.
 -- The intake worker is email-only, and SMS configuration is not changed here.
 if profile.phone is not null and (profile.notification_method='sms' or profile.email is null) then
  insert into public.notification_outbox(dedupe_key,recipient,template,payload,channel)
  values('request-sms:'||r.id,profile.phone,'customer',jsonb_build_object(
   'title','We received your ride request '||r.reference||'. This is not a booking confirmation.',
   'href','/account/requests'),'sms')
  on conflict(dedupe_key) do nothing;
 end if;
 return r;
end $$;

revoke execute on function public.create_ride_request_guarded(jsonb,uuid) from public, anon, authenticated, service_role;

-- Existing RPC name and required fields stay compatible with older forms.
-- New clients can safely retry the same store after a lost response.
create or replace function public.submit_enquiry(p jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare
 enquiry public.contact_enquiries;
 idem uuid := nullif(p->>'idempotency_key','')::uuid;
begin
 insert into public.contact_enquiries(name,email,phone,subject,category,message,idempotency_key)
 values(p->>'name',p->>'email',p->>'phone',p->>'subject',p->>'category',p->>'message',idem)
 on conflict(idempotency_key) do nothing returning * into enquiry;
 if not found then
  select * into enquiry from public.contact_enquiries where idempotency_key=idem;
  if not found or (enquiry.name,enquiry.email,enquiry.phone,enquiry.subject,enquiry.category,enquiry.message)
    is distinct from (p->>'name',p->>'email',p->>'phone',p->>'subject',p->>'category',p->>'message') then
   raise exception 'This enquiry could not be retried with different details.' using errcode='22023';
  end if;
  return enquiry.reference;
 end if;
 insert into public.notifications(audience,title,href)
 values('operations','New enquiry '||enquiry.reference,'/contact-enquiries?record='||enquiry.id);
 perform private.queue_intake_emails('contact',enquiry.id,enquiry.reference,enquiry.email,jsonb_build_object(
  'name',enquiry.name,'email',enquiry.email,'phone',enquiry.phone,
  'subject',enquiry.subject,'category',enquiry.category,'message',enquiry.message
 ));
 return enquiry.reference;
end $$;
revoke execute on function public.submit_enquiry(jsonb) from public, anon, authenticated;
grant execute on function public.submit_enquiry(jsonb) to service_role;

-- Legacy workers cannot accidentally send the scoped intake rows or replay them as generic messages.
create or replace function public.claim_notifications(batch_size int default 20) returns setof public.notification_outbox language sql security definer set search_path='' as $$
 update public.notification_outbox set state='processing',lease_until=now()+interval '2 minutes',lease_token=gen_random_uuid(),attempts=attempts+1 where id in (select id from public.notification_outbox where template not in ('intake_operations_email','intake_traveller_email') and ((state='pending' and available_at<=now()) or (state='processing' and lease_until<now())) and attempts<8 order by created_at for update skip locked limit least(batch_size,50)) returning *;
$$;

create or replace function public.claim_notification_channels(channels text[],batch_size int default 20) returns setof public.notification_outbox language sql security definer set search_path='' as $$
 update public.notification_outbox set state='processing',lease_until=now()+interval '2 minutes',lease_token=gen_random_uuid(),attempts=attempts+1 where id in(select id from public.notification_outbox where channel=any(channels) and template not in ('intake_operations_email','intake_traveller_email') and ((state='pending' and available_at<=now())or(state='processing' and lease_until<now())) and attempts<8 order by created_at for update skip locked limit least(greatest(batch_size,0),20)) returning *;
$$;

-- Opt-in dispatcher: only new tagged email rows, only from the explicit go-live cutoff.
-- Resend guarantees idempotency for 24 hours. Freeze aged uncertain attempts earlier.
create function public.claim_intake_email_notifications(not_before timestamptz,batch_size int default 4)
returns setof public.notification_outbox language plpgsql security definer set search_path='' as $$
begin
 if not_before is null then
  raise exception 'An intake email cutoff is required.' using errcode='22023';
 end if;
 update public.notification_outbox
 set state='failed',delivery_status='needs_review',lease_until=null,lease_token=null
 where template in ('intake_operations_email','intake_traveller_email') and channel='email'
   and created_at>=not_before and provider_reference is null
   and (state='pending' or (state='processing' and lease_until<now()))
   and (attempts>=8 or first_intake_email_attempt_at<=now()-interval '23 hours');

 return query update public.notification_outbox
 set state='processing',lease_until=now()+interval '2 minutes',lease_token=gen_random_uuid(),
     attempts=attempts+1,first_intake_email_attempt_at=coalesce(first_intake_email_attempt_at,now())
 where id in (
  select id from public.notification_outbox
  where template in ('intake_operations_email','intake_traveller_email') and channel='email'
    and created_at>=not_before
    and ((state='pending' and available_at<=now()) or (state='processing' and lease_until<now()))
    and (provider_reference is not null or (attempts<8 and
         (first_intake_email_attempt_at is null or first_intake_email_attempt_at>now()-interval '23 hours')))
  order by created_at,id for update skip locked limit least(greatest(coalesce(batch_size,0),0),4)
 ) returning *;
end $$;
revoke all on function public.claim_intake_email_notifications(timestamptz,int) from public, anon, authenticated, service_role;
grant execute on function public.claim_intake_email_notifications(timestamptz,int) to service_role;

commit;
