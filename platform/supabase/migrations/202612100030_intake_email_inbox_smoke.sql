begin;

-- Mark only the reserved synthetic Contact fixture; all ordinary writer payloads stay unchanged.
create or replace function private.queue_intake_emails(kind text, record_id uuid, intake_ref text, customer_email text, ops_details jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 prefix text := case when kind='contact' then 'enquiry-ops:' else 'operations:' end;
 receipt_prefix text := case when kind='contact' then 'enquiry:' else 'request:' end;
 smoke_tag jsonb := case when kind='contact'
  and ops_details->>'name'='MahiMaps Delivery Test'
  and coalesce(ops_details->>'phone','')=''
  and ops_details->>'category'='general'
  and ops_details->>'subject'='[TEST] MahiMaps inbox smoke'
  and ops_details->>'message'='Synthetic delivery test only. No action is needed.'
 then '{"smoke_test":true}'::jsonb else '{}'::jsonb end;
begin
 if kind not in ('shared_taxi','private_transfer','contact') then
  raise exception 'Unsupported intake mail type';
 end if;
 insert into public.notification_outbox(dedupe_key,recipient,template,payload,channel)
 values(prefix||record_id,'@operations','intake_operations_email',
  jsonb_build_object('kind',kind,'reference',intake_ref,'record_id',record_id,'details',ops_details)||smoke_tag,'email')
 on conflict(dedupe_key) do nothing;
 if nullif(btrim(customer_email),'') is not null then
  insert into public.notification_outbox(dedupe_key,recipient,template,payload,channel)
  values(receipt_prefix||record_id,customer_email,'intake_traveller_email',
   jsonb_build_object('kind',kind,'reference',intake_ref)||smoke_tag,'email')
  on conflict(dedupe_key) do nothing;
 end if;
end $$;
revoke all on function private.queue_intake_emails(text,uuid,text,text,jsonb) from public, anon, authenticated, service_role;

-- Test rows can never be processed by the normal intake claim, even after go-live.
create or replace function public.claim_intake_email_notifications(not_before timestamptz,batch_size int default 4)
returns setof public.notification_outbox language plpgsql security definer set search_path='' as $$
begin
 if not_before is null then
  raise exception 'An intake email cutoff is required.' using errcode='22023';
 end if;
 update public.notification_outbox
 set state='failed',delivery_status='needs_review',lease_until=null,lease_token=null
 where template in ('intake_operations_email','intake_traveller_email') and channel='email'
   and (payload->'smoke_test') is distinct from 'true'::jsonb
   and created_at>=not_before and provider_reference is null
   and (state='pending' or (state='processing' and lease_until<now()))
   and (attempts>=8 or first_intake_email_attempt_at<=now()-interval '23 hours');

 return query update public.notification_outbox
 set state='processing',lease_until=now()+interval '2 minutes',lease_token=gen_random_uuid(),
     attempts=attempts+1,first_intake_email_attempt_at=coalesce(first_intake_email_attempt_at,now())
 where id in (
  select id from public.notification_outbox
  where template in ('intake_operations_email','intake_traveller_email') and channel='email'
    and (payload->'smoke_test') is distinct from 'true'::jsonb
    and created_at>=not_before
    and ((state='pending' and available_at<=now()) or (state='processing' and lease_until<now()))
    and (provider_reference is not null or (attempts<8 and
         (first_intake_email_attempt_at is null or first_intake_email_attempt_at>now()-interval '23 hours')))
  order by created_at,id for update skip locked limit least(greatest(coalesce(batch_size,0),0),4)
 ) returning *;
end $$;
revoke all on function public.claim_intake_email_notifications(timestamptz,int) from public, anon, authenticated, service_role;
grant execute on function public.claim_intake_email_notifications(timestamptz,int) to service_role;

-- Manual inbox smoke: exact fresh Contact reference and literal approved traveller mailbox.
-- Lock the single enquiry to serialize this pair. Only two untouched jobs may obtain leases.
-- The first-attempt timestamp also prevents re-leasing if an owner resets a failed job.
create function public.claim_intake_email_smoke(smoke_reference text, smoke_traveller text)
returns setof public.notification_outbox language plpgsql security definer set search_path='' as $$
declare contact_id uuid;
begin
 if smoke_reference is null or smoke_reference !~ '^ENQ-[A-F0-9]{12}$'
    or smoke_traveller is null or char_length(smoke_traveller)>254
    or smoke_traveller !~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+[.][^[:space:]@<>,;]+$' then
  return;
 end if;

 select e.id into contact_id from public.contact_enquiries e
 where e.reference=smoke_reference and e.email=smoke_traveller
   and e.name='MahiMaps Delivery Test' and coalesce(e.phone,'')='' and e.category='general'
   and e.subject='[TEST] MahiMaps inbox smoke' and e.message='Synthetic delivery test only. No action is needed.'
   and e.created_at between now()-interval '1 hour' and now()
 for update;
 if not found then return; end if;

 return query
 with pair as materialized (
  select q.id from public.notification_outbox q
  where q.dedupe_key in ('enquiry-ops:'||contact_id,'enquiry:'||contact_id)
    and q.channel='email' and q.state='pending' and q.available_at<=now() and q.attempts=0
    and q.first_intake_email_attempt_at is null and q.provider_reference is null and q.lease_token is null
    and q.payload->'smoke_test'='true'::jsonb and q.payload->>'reference'=smoke_reference and q.payload->>'kind'='contact'
    and (
      (q.dedupe_key='enquiry-ops:'||contact_id and q.template='intake_operations_email' and q.recipient='@operations'
       and q.payload->>'record_id'=contact_id::text and q.payload->'details'->>'email'=smoke_traveller)
      or (q.dedupe_key='enquiry:'||contact_id and q.template='intake_traveller_email' and q.recipient=smoke_traveller)
    )
  for update of q
 )
 update public.notification_outbox q
 set state='processing',lease_until=now()+interval '2 minutes',lease_token=gen_random_uuid(),
     attempts=1,first_intake_email_attempt_at=now()
 where q.id in (select id from pair) and (select count(*) from pair)=2
 returning q.*;
end $$;
revoke all on function public.claim_intake_email_smoke(text,text) from public, anon, authenticated, service_role;
grant execute on function public.claim_intake_email_smoke(text,text) to service_role;

commit;
