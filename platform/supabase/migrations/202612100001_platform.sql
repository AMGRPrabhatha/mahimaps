-- Authoritative migration. Apply only to an empty staging Supabase project first.
begin;
create extension if not exists pgcrypto;
create extension if not exists btree_gist;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create type public.admin_role as enum ('owner','operations','support','content','finance');
create table public.profiles (
 id uuid primary key references auth.users on delete cascade, full_name text not null default '',
 email text, phone text check(phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'), whatsapp text,
 country text, notification_method text not null default 'email' check(notification_method in ('email','sms')),
 deletion_requested_at timestamptz, created_at timestamptz not null default now()
);
create table public.admin_profiles(id uuid primary key references auth.users on delete cascade, role public.admin_role not null, active boolean not null default true, invited_by uuid references auth.users, created_at timestamptz not null default now());
create function public.has_role(roles public.admin_role[]) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((auth.jwt()->>'aal')='aal2',false) and exists(select 1 from public.admin_profiles where id=auth.uid() and active and role=any(roles));
$$;
create function private.require_role(roles public.admin_role[]) returns void language plpgsql security definer set search_path='' as $$ begin if not public.has_role(roles) then raise exception 'Forbidden' using errcode='42501'; end if; end $$;
create function private.reference(prefix text) returns text language sql volatile set search_path='' as $$ select prefix||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)) $$;
create table public.drivers (
 id uuid primary key default gen_random_uuid(), full_name text not null, phone text not null, whatsapp text,
 base_location text, regions text[] default '{}', frequent_routes text, licence_number text,
 licence_expiry date, verified boolean not null default false, active boolean not null default true,
 internal_notes text, created_at timestamptz not null default now()
);
create table public.vehicles (
 id uuid primary key default gen_random_uuid(), driver_id uuid references public.drivers, category text not null,
 make_model text not null, registration text not null unique, passenger_capacity integer not null check(passenger_capacity between 1 and 60),
 small_luggage_capacity integer not null default 0 check(small_luggage_capacity>=0), large_luggage_capacity integer not null default 0 check(large_luggage_capacity>=0),
 child_seats integer not null default 0 check(child_seats>=0), accessible boolean not null default false,
 air_conditioning boolean not null default true, insurance_expiry date, verified boolean not null default false, active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.driver_documents(id uuid primary key default gen_random_uuid(), driver_id uuid not null references public.drivers, path text not null, document_type text not null, expires_on date, created_at timestamptz not null default now());
create table public.vehicle_documents(id uuid primary key default gen_random_uuid(), vehicle_id uuid not null references public.vehicles, path text not null, document_type text not null, expires_on date, created_at timestamptz not null default now());
create table public.ride_requests (
 id uuid primary key default gen_random_uuid(), reference text not null unique default private.reference('REQ'), customer_id uuid not null references public.profiles,
 idempotency_key uuid not null, kind text not null default 'shared' check(kind in ('shared','private','return','airport','hotel','intercity','custom')),
 pickup_town text not null, pickup_address text not null, destination_town text not null, dropoff_address text not null,
 travel_date date not null, pickup_time time not null, flexible boolean not null default false, earliest_time time, latest_time time,
 adults integer not null check(adults between 1 and 60), children integer not null default 0 check(children between 0 and 60),
 small_luggage integer not null default 0 check(small_luggage between 0 and 60), large_luggage integer not null default 0 check(large_luggage between 0 and 60),
 child_seats integer not null default 0 check(child_seats between 0 and 20), accessibility text not null default '', notes text not null default '',
 shared_consent boolean not null, terms_version text not null,
 status text not null default 'submitted' check(status in ('submitted','under_review','finding_driver','trip_proposed','quotation_sent','quotation_accepted','confirmed','completed','cancelled','rejected','expired')),
 created_at timestamptz not null default now(), unique(customer_id,idempotency_key), check(adults+children<=60),
 check(not flexible or (earliest_time is not null and latest_time is not null and earliest_time<=latest_time)), check(kind<>'shared' or shared_consent)
);
create table public.trips (
 id uuid primary key default gen_random_uuid(), reference text not null unique default private.reference('TRIP'), kind text not null default 'shared' check(kind in ('shared','private')),
 driver_id uuid references public.drivers, vehicle_id uuid references public.vehicles, departure_at timestamptz not null, arrival_at timestamptz not null,
 status text not null default 'draft' check(status in ('draft','planning','driver_assigned','awaiting_customer_confirmations','ready_to_confirm','confirmed','in_progress','completed','cancelled')),
 needs_review boolean not null default false, internal_notes text, created_at timestamptz not null default now(), check(arrival_at>departure_at),
 exclude using gist(driver_id with =, tstzrange(departure_at,arrival_at,'[)') with &&) where(status in ('confirmed','in_progress')),
 exclude using gist(vehicle_id with =, tstzrange(departure_at,arrival_at,'[)') with &&) where(status in ('confirmed','in_progress'))
);
create table public.quotations (
 id uuid primary key default gen_random_uuid(), reference text not null unique default private.reference('QUO'), request_id uuid not null references public.ride_requests,
 customer_id uuid not null references public.profiles, trip_id uuid not null references public.trips,
 version integer not null check(version>0), price_minor bigint not null check(price_minor>0), currency text not null default 'LKR' check(currency ~ '^[A-Z]{3}$'),
 pickup_at timestamptz not null, valid_until timestamptz not null, snapshot jsonb not null,
 status text not null default 'draft' check(status in ('draft','sent','accepted','rejected','expired','superseded')),
 created_at timestamptz not null default now(), unique(request_id,version)
);
create unique index one_current_quote on public.quotations(request_id) where status in ('draft','sent','accepted');
create table public.trip_bookings (
 id uuid primary key default gen_random_uuid(), reference text not null unique default private.reference('BOOK'), request_id uuid not null references public.ride_requests,
 customer_id uuid not null references public.profiles, trip_id uuid not null references public.trips, quotation_id uuid references public.quotations,
 accepted_snapshot jsonb, status text not null default 'awaiting_acceptance' check(status in ('awaiting_acceptance','accepted','confirmed','picked_up','dropped_off','completed','cancelled')),
 cancellation_requested_at timestamptz, cancellation_reason text, created_at timestamptz not null default now()
);
create unique index one_active_assignment on public.trip_bookings(request_id) where status<>'cancelled';
create table public.trip_stops (
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 booking_id uuid not null references public.trip_bookings, position integer not null check(position>=0), kind text not null check(kind in ('pickup','dropoff')),
 town text not null, address text not null, arrival_at timestamptz not null, unique(trip_id,position), unique(booking_id,kind)
);
create table public.trip_finances(trip_id uuid primary key references public.trips, currency text not null default 'LKR' check(currency ~ '^[A-Z]{3}$'), driver_cost_minor bigint not null default 0 check(driver_cost_minor>=0), other_cost_minor bigint not null default 0 check(other_cost_minor>=0), commission_method text not null default 'manual' check(commission_method in ('manual','fixed','percentage')), commission_value numeric(14,4) not null default 0 check(commission_value>=0));
create table public.payments(
 id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.trip_bookings, customer_id uuid not null references public.profiles,
 amount_minor bigint not null check(amount_minor>0), currency text not null check(currency ~ '^[A-Z]{3}$'), kind text not null check(kind in ('payment','refund')),
 method text not null check(method in ('cash','bank_transfer')), reference text not null, evidence_path text,
 idempotency_key uuid not null unique, recorded_by uuid not null references auth.users, created_at timestamptz not null default now()
);
create table public.driver_payouts(id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips, amount_minor bigint not null check(amount_minor>0), currency text not null, reference text not null, idempotency_key uuid not null unique, recorded_by uuid not null references auth.users, created_at timestamptz not null default now());
create table public.booking_status_history(id uuid primary key default gen_random_uuid(), entity_type text not null, entity_id uuid not null, old_status text, new_status text not null, actor_id uuid, reason text, created_at timestamptz not null default now());
create table public.internal_notes(id uuid primary key default gen_random_uuid(), request_id uuid not null references public.ride_requests, note text not null, actor_id uuid not null references auth.users, created_at timestamptz not null default now());
create table public.notifications(id uuid primary key default gen_random_uuid(), dedupe_key text unique, recipient_id uuid references auth.users, audience text not null check(audience in ('customer','operations')), title text not null, href text not null, read_at timestamptz, created_at timestamptz not null default now());
create table public.notification_reads(notification_id uuid references public.notifications on delete cascade, user_id uuid references auth.users, primary key(notification_id,user_id));
create table public.notification_outbox(id uuid primary key default gen_random_uuid(), dedupe_key text not null unique, recipient text not null, template text not null, payload jsonb not null, state text not null default 'pending' check(state in ('pending','processing','sent','failed')), attempts integer not null default 0, available_at timestamptz not null default now(), lease_until timestamptz, lease_token uuid, created_at timestamptz not null default now());
create table public.notification_delivery_logs(id uuid primary key default gen_random_uuid(), outbox_id uuid not null references public.notification_outbox, attempt integer not null, success boolean not null, error_code text, created_at timestamptz not null default now());
-- Structured content consolidates tours, destinations, pages, services, blogs, FAQs and testimonials.
create table public.content_entries(id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('page','tour','destination','service','blog','faq','testimonial')), slug text not null, title text not null, summary text not null default '', body jsonb not null default '[]', image_url text, image_alt text, category text, metadata jsonb not null default '{}', status text not null default 'draft' check(status in ('draft','published','archived')), sort_order integer not null default 0, published_at timestamptz, updated_at timestamptz not null default now(), unique(kind,slug));
create table public.media_assets(id uuid primary key default gen_random_uuid(), path text not null unique, url text not null, title text not null, alt text not null, caption text not null default '', category text not null default 'other', published boolean not null default false, sort_order integer not null default 0, bytes bigint not null check(bytes>=0), created_at timestamptz not null default now());
create table public.site_settings(key text primary key, value jsonb not null, public boolean not null default false, updated_at timestamptz not null default now());
create table public.redirects(id uuid primary key default gen_random_uuid(), source text not null unique check(source like '/%'), destination text not null check(destination like '/%' and destination not like '//%'), permanent boolean not null default true);
create table public.contact_enquiries(id uuid primary key default gen_random_uuid(), reference text not null unique default private.reference('ENQ'), name text not null, email text not null, phone text, subject text not null, category text not null, message text not null, status text not null default 'new' check(status in ('new','replied','closed')), created_at timestamptz not null default now());
create table public.audit_logs(id uuid primary key default gen_random_uuid(), actor_id uuid, action text not null, table_name text not null, record_id text, created_at timestamptz not null default now());
create table private.rate_limits(key text primary key, count integer not null, reset_at timestamptz not null);
create function private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$ begin
 insert into public.audit_logs(actor_id,action,table_name,record_id) values(auth.uid(),TG_OP,TG_TABLE_NAME,coalesce(to_jsonb(new)->>'id',to_jsonb(old)->>'id',to_jsonb(new)->>'key'));
 if TG_OP='UPDATE' and to_jsonb(old)->>'status' is distinct from to_jsonb(new)->>'status' then
 insert into public.booking_status_history(entity_type,entity_id,old_status,new_status,actor_id) values(TG_TABLE_NAME,(to_jsonb(new)->>'id')::uuid,to_jsonb(old)->>'status',to_jsonb(new)->>'status',auth.uid()); end if;
 return coalesce(new,old); end $$;
create function private.bootstrap_profile() returns trigger language plpgsql security definer set search_path='' as $$ begin
 insert into public.profiles(id,email,phone) values(new.id,new.email,nullif(new.phone,'')) on conflict(id) do nothing; return new; end $$;
create trigger auth_profile after insert on auth.users for each row execute function private.bootstrap_profile();
-- API-facing tables are deny-by-default, then explicit read scopes and RPC-only mutations.
do $$ declare t text; begin
 for t in select tablename from pg_tables where schemaname='public' loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 if t not in ('audit_logs','booking_status_history','notification_delivery_logs','notification_outbox','notification_reads') then execute format('create trigger audit_change after insert or update or delete on public.%I for each row execute function private.audit_change()',t); end if;
 end loop; end $$;
grant select on public.content_entries,public.media_assets,public.site_settings,public.redirects to anon;
create policy content_read on public.content_entries for select using(status='published' or public.has_role(array['owner','content']::public.admin_role[]));
create policy media_read on public.media_assets for select using(published or public.has_role(array['owner','content']::public.admin_role[]));
create policy settings_read on public.site_settings for select using(public or public.has_role(array['owner','content']::public.admin_role[]));
create policy redirects_read on public.redirects for select using(true);
create policy profile_read on public.profiles for select using(id=auth.uid() or public.has_role(array['owner','operations','support']::public.admin_role[]));
create policy admin_self on public.admin_profiles for select using(id=auth.uid() or public.has_role(array['owner']::public.admin_role[]));
do $$ declare t text; begin
 foreach t in array array['ride_requests','quotations','trip_bookings'] loop
 execute format('create policy own_read on public.%I for select using(customer_id=auth.uid() or public.has_role(array[''owner'',''operations'',''support'']::public.admin_role[]))',t); end loop;
 foreach t in array array['drivers','vehicles','driver_documents','vehicle_documents','trips','trip_stops','internal_notes','contact_enquiries','booking_status_history'] loop
 execute format('create policy operations_read on public.%I for select using(public.has_role(array[''owner'',''operations'',''support'']::public.admin_role[]))',t); end loop;
 foreach t in array array['trip_finances','driver_payouts'] loop
 execute format('create policy finance_read on public.%I for select using(public.has_role(array[''owner'',''finance'']::public.admin_role[]))',t); end loop;
 foreach t in array array['notification_outbox','notification_delivery_logs','audit_logs'] loop
 execute format('create policy owner_read on public.%I for select using(public.has_role(array[''owner'']::public.admin_role[]))',t); end loop;
end $$;
-- Payment evidence and recorder identity are not customer-visible. Customer projection is through RPC below.
create policy payments_admin on public.payments for select using(public.has_role(array['owner','finance']::public.admin_role[]));
create policy notifications_read on public.notifications for select using(recipient_id=auth.uid() or (audience='operations' and public.has_role(array['owner','operations','support']::public.admin_role[])));
create policy notification_reads_own on public.notification_reads for select using(user_id=auth.uid());

create function public.update_profile(p jsonb) returns void language plpgsql security definer set search_path='' as $$ begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 update public.profiles set full_name=left(p->>'full_name',150), whatsapp=nullif(p->>'whatsapp',''),country=left(p->>'country',100),notification_method=coalesce(p->>'notification_method','email') where id=auth.uid();
end $$;
create function public.request_account_deletion() returns void language plpgsql security definer set search_path='' as $$ begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 update public.profiles set deletion_requested_at=now() where id=auth.uid();
 insert into public.notifications(audience,title,href) values('operations','Account deletion review requested','/customers');
end $$;
create function private.queue_notice(customer uuid, dedupe text, title text, href text) returns void language plpgsql security definer set search_path='' as $$ declare recipient text; begin
 select email into recipient from public.profiles where id=customer;
 insert into public.notifications(dedupe_key,recipient_id,audience,title,href) values(dedupe,customer,'customer',title,href) on conflict(dedupe_key) do nothing;
 if recipient is not null then insert into public.notification_outbox(dedupe_key,recipient,template,payload) values(dedupe,recipient,'customer',jsonb_build_object('title',title,'href',href)) on conflict(dedupe_key) do nothing; end if;
end $$;
create function public.create_ride_request(p jsonb, idem uuid) returns public.ride_requests language plpgsql security definer set search_path='' as $$ declare r public.ride_requests; begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.profiles where id=auth.uid() for update;
 select * into r from public.ride_requests where customer_id=auth.uid() and idempotency_key=idem; if found then return r; end if;
 if (p->>'travel_date')::date<(now() at time zone 'Asia/Colombo')::date or ((p->>'travel_date')::date+(p->>'pickup_time')::time) at time zone 'Asia/Colombo' <= now() then raise exception 'Pickup must be in the future'; end if;
 if (select count(*) from public.ride_requests where customer_id=auth.uid() and created_at>now()-interval '1 hour')>=10 then raise exception 'Request limit reached' using errcode='P0001'; end if;
 insert into public.ride_requests(customer_id,idempotency_key,kind,pickup_town,pickup_address,destination_town,dropoff_address,travel_date,pickup_time,flexible,earliest_time,latest_time,adults,children,small_luggage,large_luggage,child_seats,accessibility,notes,shared_consent,terms_version)
 values(auth.uid(),idem,p->>'kind',p->>'pickup_town',p->>'pickup_address',p->>'destination_town',p->>'dropoff_address',(p->>'travel_date')::date,(p->>'pickup_time')::time,(p->>'flexible')::boolean,nullif(p->>'earliest_time','')::time,nullif(p->>'latest_time','')::time,(p->>'adults')::int,(p->>'children')::int,(p->>'small_luggage')::int,(p->>'large_luggage')::int,(p->>'child_seats')::int,coalesce(p->>'accessibility',''),coalesce(p->>'notes',''),(p->>'shared_consent')::boolean,p->>'terms_version') returning * into r;
 insert into public.notifications(audience,title,href) values('operations','New ride request '||r.reference,'/ride-requests?record='||r.id);
 insert into public.notification_outbox(dedupe_key,recipient,template,payload) values('operations:'||r.id,'@operations','operations',jsonb_build_object('title','New ride request '||r.reference,'href','/ride-requests?record='||r.id));
 perform private.queue_notice(auth.uid(),'request:'||r.id,'Your ride request has been received. Our team will arrange a suitable shared taxi and contact you with a personalized quotation.','/account/requests');
 return r;
end $$;
create function public.set_request_status(request uuid, next_status text, reason text) returns void language plpgsql security definer set search_path='' as $$ declare old_status text; begin
 perform private.require_role(array['owner','operations','support']::public.admin_role[]);
 select status into old_status from public.ride_requests where id=request for update;
 if not ((old_status='submitted' and next_status='under_review') or (old_status='under_review' and next_status='finding_driver') or (next_status in ('cancelled','rejected','expired') and old_status in ('submitted','under_review','finding_driver','trip_proposed','quotation_sent'))) then raise exception 'Invalid request transition'; end if;
 if next_status in ('cancelled','rejected','expired') and length(trim(reason))<3 then raise exception 'Reason required'; end if;
 if exists(select 1 from public.trip_bookings where request_id=request and status<>'cancelled') and next_status in ('cancelled','rejected','expired') then raise exception 'Resolve active booking first'; end if;
 update public.ride_requests set status=next_status where id=request;
 insert into public.internal_notes(request_id,note,actor_id) values(request,reason,auth.uid());
end $$;

create function public.save_trip(p jsonb, request_ids uuid[], stops jsonb, trip_uuid uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare tid uuid; rid uuid; bid uuid; s jsonb; r public.ride_requests; begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 if cardinality(request_ids)<1 then raise exception 'Select at least one request'; end if;
 -- Stable lock order serializes concurrent assignment of the same independent requests.
 perform 1 from public.ride_requests where id=any(request_ids) order by id for update;
 if trip_uuid is not null then
 perform 1 from public.trips where id=trip_uuid and status in ('draft','planning','driver_assigned','awaiting_customer_confirmations','ready_to_confirm') for update;
 if not found then raise exception 'Trip cannot be edited'; end if;
 if exists(select 1 from public.trip_bookings where trip_id=trip_uuid and status in ('accepted','confirmed','picked_up','dropped_off','completed')) then raise exception 'Accepted arrangements are immutable; cancel and requote with approval'; end if;
 if exists(select 1 from public.quotations where trip_id=trip_uuid and status in ('sent','accepted')) then raise exception 'Withdraw quotations before editing'; end if;
 if exists(select 1 from public.trip_bookings where trip_id=trip_uuid and status<>'cancelled' and not(request_id=any(request_ids))) then raise exception 'Cancel removed bookings explicitly'; end if;
 tid:=trip_uuid;
 update public.trips set driver_id=nullif(p->>'driver_id','')::uuid, vehicle_id=nullif(p->>'vehicle_id','')::uuid,departure_at=(p->>'departure_at')::timestamptz,arrival_at=(p->>'arrival_at')::timestamptz,kind=p->>'kind',internal_notes=p->>'internal_notes',status='planning' where id=tid;
 delete from public.trip_stops where trip_id=tid;
 else
 insert into public.trips(driver_id,vehicle_id,departure_at,arrival_at,kind,status,internal_notes) values(nullif(p->>'driver_id','')::uuid,nullif(p->>'vehicle_id','')::uuid,(p->>'departure_at')::timestamptz,(p->>'arrival_at')::timestamptz,p->>'kind','planning',p->>'internal_notes') returning id into tid;
 end if;
 if (p->>'kind')='private' and cardinality(request_ids)<>1 then raise exception 'Private trips require one customer request'; end if;
 foreach rid in array request_ids loop
 select * into strict r from public.ride_requests where id=rid;
 if r.status in ('confirmed','completed','cancelled','rejected','expired') then raise exception 'Request unavailable'; end if;
 if (p->>'kind')='shared' and (r.kind<>'shared' or not r.shared_consent) then raise exception 'Shared consent required'; end if;
 select id into bid from public.trip_bookings where request_id=rid and trip_id=tid and status<>'cancelled';
 if not found then insert into public.trip_bookings(request_id,customer_id,trip_id) values(rid,r.customer_id,tid) returning id into bid; end if;
 update public.ride_requests set status='trip_proposed' where id=rid;
 end loop;
 for s in select value from jsonb_array_elements(stops) loop
 select id into strict bid from public.trip_bookings where request_id=(s->>'request_id')::uuid and trip_id=tid and status<>'cancelled';
 select * into strict r from public.ride_requests where id=(s->>'request_id')::uuid;
 insert into public.trip_stops(trip_id,booking_id,position,kind,town,address,arrival_at) values(tid,bid,(s->>'position')::int,s->>'kind',case when s->>'kind'='pickup' then r.pickup_town else r.destination_town end,case when s->>'kind'='pickup' then r.pickup_address else r.dropoff_address end,(s->>'arrival_at')::timestamptz);
 end loop;
 if exists(select 1 from public.trip_bookings b where b.trip_id=tid and b.status<>'cancelled' and (select count(*) from public.trip_stops where booking_id=b.id)<>2) then raise exception 'Every booking needs pickup and drop-off'; end if;
 if exists(select 1 from public.trip_stops a join public.trip_stops b on a.booking_id=b.booking_id and a.kind='pickup' and b.kind='dropoff' where a.trip_id=tid and a.position>=b.position) then raise exception 'Pickup must precede drop-off'; end if;
 return tid;
end $$;

create function private.validate_trip(tid uuid) returns void language plpgsql security definer set search_path='' as $$
declare t public.trips; v public.vehicles; d public.drivers; s record; people int:=0; small_bags int:=0; large_bags int:=0; seats int:=0; last_time timestamptz; sign int; begin
 select * into strict t from public.trips where id=tid;
 select * into strict v from public.vehicles where id=t.vehicle_id for update;
 select * into strict d from public.drivers where id=t.driver_id for update;
 if not(v.verified and v.active and d.verified and d.active) or v.driver_id is distinct from d.id or d.licence_expiry is null or d.licence_expiry<(t.arrival_at at time zone 'Asia/Colombo')::date or v.insurance_expiry is null or v.insurance_expiry<(t.arrival_at at time zone 'Asia/Colombo')::date then raise exception 'Verified authorized driver, vehicle and current documents required'; end if;
 if exists(select 1 from public.driver_documents where driver_id=d.id and expires_on<(t.arrival_at at time zone 'Asia/Colombo')::date) or exists(select 1 from public.vehicle_documents where vehicle_id=v.id and expires_on<(t.arrival_at at time zone 'Asia/Colombo')::date) then raise exception 'Expired supporting documents'; end if;
 if exists(select 1 from public.trip_bookings b where b.trip_id=tid and b.status<>'cancelled' and (select count(*) from public.trip_stops where booking_id=b.id)<>2) then raise exception 'Incomplete stops'; end if;
 for s in select ts.*,r.adults+r.children as passengers,r.small_luggage,r.large_luggage,r.child_seats,r.accessibility,r.travel_date,r.flexible,r.pickup_time,r.earliest_time,r.latest_time from public.trip_stops ts join public.trip_bookings b on b.id=ts.booking_id join public.ride_requests r on r.id=b.request_id where ts.trip_id=tid and b.status<>'cancelled' order by ts.position loop
 if s.arrival_at<t.departure_at or s.arrival_at>t.arrival_at or (last_time is not null and s.arrival_at<last_time) then raise exception 'Stop time outside trip or chronological order'; end if;
 last_time:=s.arrival_at;
 if s.kind='pickup' then
 if (s.arrival_at at time zone 'Asia/Colombo')::date<>s.travel_date then raise exception 'Incompatible travel date'; end if;
 if (s.flexible and ((s.arrival_at at time zone 'Asia/Colombo')::time<s.earliest_time or (s.arrival_at at time zone 'Asia/Colombo')::time>s.latest_time)) or (not s.flexible and (s.arrival_at at time zone 'Asia/Colombo')::time<>s.pickup_time) then raise exception 'Pickup outside approved window'; end if;
 if length(s.accessibility)>0 and not v.accessible then raise exception 'Accessibility requirements need an accessible vehicle'; end if;
 sign:=1;
 else sign:=-1; end if;
 people:=people+sign*s.passengers; small_bags:=small_bags+sign*s.small_luggage; large_bags:=large_bags+sign*s.large_luggage; seats:=seats+sign*s.child_seats;
 if people<0 or small_bags<0 or large_bags<0 or seats<0 then raise exception 'Drop-off before pickup'; end if;
 if people>v.passenger_capacity or small_bags>v.small_luggage_capacity or large_bags>v.large_luggage_capacity or seats>v.child_seats then raise exception 'Vehicle capacity exceeded on route segment'; end if;
 end loop;
 if people<>0 or small_bags<>0 or large_bags<>0 or seats<>0 then raise exception 'Incomplete route'; end if;
end $$;

create function public.send_quotation(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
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
 values(r.id,r.customer_id,b.trip_id,ver,(p->>'price_minor')::bigint,p->>'currency',pickup.arrival_at,(p->>'valid_until')::timestamptz,jsonb_build_object('pickup_town',r.pickup_town,'pickup_address',r.pickup_address,'destination_town',r.destination_town,'dropoff_address',r.dropoff_address,'pickup_at',pickup.arrival_at,'dropoff_at',dropoff.arrival_at,'passengers',r.adults+r.children,'price_minor',(p->>'price_minor')::bigint,'currency',p->>'currency','included',p->>'included','fees',p->>'fees','terms',p->>'terms','notes',p->>'notes'),'sent') returning id into qid;
 update public.trip_bookings set quotation_id=qid where id=b.id;
 update public.ride_requests set status='quotation_sent' where id=r.id;
 update public.trips set status='awaiting_customer_confirmations' where id=b.trip_id;
 perform private.queue_notice(r.customer_id,'quote:'||qid,'Your personalized quotation is ready','/account/quotations');
 return qid;
end $$;
create function public.respond_quotation(quotation uuid, accept boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare q public.quotations; b public.trip_bookings; request_uuid uuid; begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select request_id into request_uuid from public.quotations where id=quotation and customer_id=auth.uid();
 if not found then raise exception 'Quotation unavailable'; end if;
 perform 1 from public.ride_requests where id=request_uuid for update;
 select * into strict q from public.quotations where id=quotation and customer_id=auth.uid() for update;
 select * into strict b from public.trip_bookings where request_id=q.request_id and quotation_id=q.id and customer_id=auth.uid() and status<>'cancelled' for update;
 if q.status='accepted' and accept then return b.id; end if;
 if q.status<>'sent' or q.valid_until<=now() or b.status<>'awaiting_acceptance' then raise exception 'Quotation expired or no longer current'; end if;
 if accept then
 update public.quotations set status='accepted' where id=q.id;
 update public.trip_bookings set status='accepted',accepted_snapshot=q.snapshot where id=b.id;
 update public.ride_requests set status='quotation_accepted' where id=q.request_id;
 else update public.quotations set status='rejected' where id=q.id; end if;
 insert into public.notifications(audience,title,href) values('operations',case when accept then 'Quotation accepted' else 'Quotation rejected' end,'/quotations?record='||q.id);
 return b.id;
end $$;
create function public.confirm_trip(trip uuid) returns void language plpgsql security definer set search_path='' as $$ declare booking_row record; begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 perform 1 from public.trips where id=trip and status in ('planning','driver_assigned','awaiting_customer_confirmations','ready_to_confirm') for update;
 if not found then raise exception 'Trip cannot be confirmed'; end if;
 if exists(select 1 from public.trips where id=trip and departure_at<=now()) then raise exception 'Cannot confirm a past departure'; end if;
 perform 1 from public.trip_bookings where trip_id=trip order by id for update;
 if not exists(select 1 from public.trip_bookings where trip_id=trip and status='accepted') or exists(select 1 from public.trip_bookings where trip_id=trip and status not in ('accepted','cancelled')) then raise exception 'Every active booking must have an accepted quotation'; end if;
 if exists(select 1 from public.trip_bookings b join public.quotations q on q.id=b.quotation_id left join public.trip_stops s on s.booking_id=b.id and s.kind='pickup' where b.trip_id=trip and b.status='accepted' and (q.status<>'accepted' or b.accepted_snapshot is distinct from q.snapshot or s.arrival_at is distinct from q.pickup_at)) then raise exception 'Accepted arrangements changed'; end if;
 perform private.validate_trip(trip);
 update public.trips set status='confirmed',needs_review=false where id=trip;
 for booking_row in select * from public.trip_bookings where trip_id=trip and status='accepted' loop
 update public.trip_bookings set status='confirmed' where id=booking_row.id;
 update public.ride_requests set status='confirmed' where id=booking_row.request_id;
 perform private.queue_notice(booking_row.customer_id,'confirmed:'||booking_row.id,'Your journey is confirmed','/account/bookings');
 end loop;
end $$;
create function public.cancel_booking(booking uuid, reason text, approve boolean default false) returns void language plpgsql security definer set search_path='' as $$ declare b public.trip_bookings; admin boolean; begin
 admin:=public.has_role(array['owner','operations','support']::public.admin_role[]);
 select * into strict b from public.trip_bookings where id=booking and (customer_id=auth.uid() or admin) for update;
 if length(trim(reason))<3 then raise exception 'Cancellation reason required'; end if;
 if b.status in ('completed','cancelled','dropped_off') then raise exception 'Booking cannot be cancelled'; end if;
 if approve and not admin then raise exception 'Forbidden' using errcode='42501'; end if;
 update public.trip_bookings set cancellation_requested_at=now(),cancellation_reason=reason where id=b.id;
 if approve then
 update public.trip_bookings set status='cancelled' where id=b.id;
 update public.ride_requests set status='cancelled' where id=b.request_id;
 update public.trips set needs_review=true where id=b.trip_id;
 perform private.queue_notice(b.customer_id,'cancelled:'||b.id,'Your booking cancellation has been recorded','/account/bookings');
 end if;
 insert into public.notifications(audience,title,href) values('operations','Cancellation requires review','/bookings?record='||b.id);
end $$;
create function public.progress_trip(trip uuid, next_status text) returns void language plpgsql security definer set search_path='' as $$ declare old_status text; booking_row record; begin
 perform private.require_role(array['owner','operations']::public.admin_role[]);
 select status into strict old_status from public.trips where id=trip for update;
 if not((old_status='confirmed' and next_status='in_progress') or (old_status='in_progress' and next_status='completed')) then raise exception 'Invalid trip transition'; end if;
 if next_status='completed' and exists(select 1 from public.trip_bookings where trip_id=trip and status not in ('dropped_off','completed','cancelled')) then raise exception 'Record every active passenger drop-off before completion'; end if;
 update public.trips set status=next_status where id=trip;
 if next_status='completed' then
 update public.trip_bookings set status='completed' where trip_id=trip and status<>'cancelled';
 update public.ride_requests set status='completed' where id in (select request_id from public.trip_bookings where trip_id=trip and status='completed');
 for booking_row in select id,customer_id from public.trip_bookings where trip_id=trip and status='completed' loop perform private.queue_notice(booking_row.customer_id,'completed:'||booking_row.id,'Your journey is complete. Thank you for travelling with MahiMaps.','/account/history'); end loop; end if;
end $$;
create function public.record_payment(p jsonb, idem uuid) returns uuid language plpgsql security definer set search_path='' as $$ declare b public.trip_bookings; q public.quotations; pid uuid; paid bigint; refunded bigint; begin
 perform private.require_role(array['owner','finance']::public.admin_role[]);
 select id into pid from public.payments where idempotency_key=idem; if found then return pid; end if;
 select * into strict b from public.trip_bookings where id=(p->>'booking_id')::uuid for update;
 select id into pid from public.payments where idempotency_key=idem; if found then return pid; end if;
 select * into strict q from public.quotations where id=b.quotation_id and status='accepted';
 if q.currency<>p->>'currency' then raise exception 'Currency mismatch'; end if;
 select coalesce(sum(amount_minor) filter(where kind='payment'),0),coalesce(sum(amount_minor) filter(where kind='refund'),0) into paid,refunded from public.payments where booking_id=b.id;
 if (p->>'amount_minor')::bigint<=0 or ((p->>'kind')='refund' and (p->>'amount_minor')::bigint>paid-refunded) or ((p->>'kind')='payment' and paid-refunded+(p->>'amount_minor')::bigint>q.price_minor) then raise exception 'Invalid amount or outstanding balance'; end if;
 insert into public.payments(booking_id,customer_id,amount_minor,currency,kind,method,reference,evidence_path,idempotency_key,recorded_by) values(b.id,b.customer_id,(p->>'amount_minor')::bigint,p->>'currency',p->>'kind',p->>'method',p->>'reference',p->>'evidence_path',idem,auth.uid()) returning id into pid;
 perform private.queue_notice(b.customer_id,'payment:'||pid,'A payment or refund has been recorded','/account/bookings'); return pid;
end $$;
create function public.record_payout(p jsonb, idem uuid) returns uuid language plpgsql security definer set search_path='' as $$ declare pid uuid; f public.trip_finances; paid bigint; begin
 perform private.require_role(array['owner','finance']::public.admin_role[]);
 select * into strict f from public.trip_finances where trip_id=(p->>'trip_id')::uuid for update;
 select id into pid from public.driver_payouts where idempotency_key=idem; if found then return pid; end if;
 select coalesce(sum(amount_minor),0) into paid from public.driver_payouts where trip_id=f.trip_id;
 if p->>'currency'<>f.currency or (p->>'amount_minor')::bigint<=0 or paid+(p->>'amount_minor')::bigint>f.driver_cost_minor then raise exception 'Invalid payout'; end if;
 insert into public.driver_payouts(trip_id,amount_minor,currency,reference,idempotency_key,recorded_by) values(f.trip_id,(p->>'amount_minor')::bigint,f.currency,p->>'reference',idem,auth.uid()) returning id into pid; return pid;
end $$;
create function public.customer_bookings() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'reference',b.reference,'status',b.status,'cancellation_requested_at',b.cancellation_requested_at,'journey',b.accepted_snapshot,'trip_status',t.status,'driver',case when b.status in ('confirmed','picked_up','dropped_off','completed') then jsonb_build_object('name',d.full_name,'phone',d.phone,'vehicle',v.make_model,'registration',v.registration) else null end,'payments',(select coalesce(jsonb_agg(jsonb_build_object('amount_minor',p.amount_minor,'currency',p.currency,'kind',p.kind,'method',p.method,'reference',p.reference,'created_at',p.created_at)),'[]') from public.payments p where p.booking_id=b.id)) order by b.created_at desc),'[]') from public.trip_bookings b join public.trips t on t.id=b.trip_id left join public.drivers d on d.id=t.driver_id left join public.vehicles v on v.id=t.vehicle_id where b.customer_id=auth.uid();
$$;
create function public.mark_notifications(notification uuid default null) returns void language plpgsql security definer set search_path='' as $$ begin
 insert into public.notification_reads(notification_id,user_id) select id,auth.uid() from public.notifications where (notification is null or id=notification) and (recipient_id=auth.uid() or (audience='operations' and public.has_role(array['owner','operations','support']::public.admin_role[]))) on conflict do nothing;
end $$;
-- Durable worker leasing. Only service role may claim or finish jobs.
create function public.claim_notifications(batch_size int default 20) returns setof public.notification_outbox language sql security definer set search_path='' as $$
 update public.notification_outbox set state='processing',lease_until=now()+interval '2 minutes',lease_token=gen_random_uuid(),attempts=attempts+1 where id in (select id from public.notification_outbox where ((state='pending' and available_at<=now()) or (state='processing' and lease_until<now())) and attempts<8 order by created_at for update skip locked limit least(batch_size,50)) returning *;
$$;
create function public.finish_notification(job uuid, lease uuid, ok boolean, code text default null) returns void language plpgsql security definer set search_path='' as $$ declare tries int; begin
 select attempts into tries from public.notification_outbox where id=job and state='processing' and lease_token=lease for update; if not found then return; end if;
 insert into public.notification_delivery_logs(outbox_id,attempt,success,error_code) values(job,tries,ok,left(code,100));
 update public.notification_outbox set state=case when ok then 'sent' when tries>=8 then 'failed' else 'pending' end,available_at=now()+make_interval(secs=>least(3600,30*power(2,tries)::int)),lease_until=null,lease_token=null where id=job;
end $$;
create function public.check_rate_limit(bucket text, max_count int, window_seconds int) returns boolean language plpgsql security definer set search_path='' as $$ declare n int; begin
 insert into private.rate_limits(key,count,reset_at) values(bucket,1,now()+make_interval(secs=>window_seconds)) on conflict(key) do update set count=case when private.rate_limits.reset_at<now() then 1 else private.rate_limits.count+1 end,reset_at=case when private.rate_limits.reset_at<now() then now()+make_interval(secs=>window_seconds) else private.rate_limits.reset_at end returning count into n; return n<=max_count;
end $$;
create function public.submit_enquiry(p jsonb) returns text language plpgsql security definer set search_path='' as $$ declare ref text; eid uuid; begin
 insert into public.contact_enquiries(name,email,phone,subject,category,message) values(p->>'name',p->>'email',p->>'phone',p->>'subject',p->>'category',p->>'message') returning id,reference into eid,ref;
 insert into public.notifications(audience,title,href) values('operations','New enquiry '||ref,'/contact-enquiries?record='||eid);
 insert into public.notification_outbox(dedupe_key,recipient,template,payload) values('enquiry-ops:'||eid,'@operations','operations',jsonb_build_object('title','New enquiry '||ref,'href','/contact-enquiries'));
 insert into public.notification_outbox(dedupe_key,recipient,template,payload) values('enquiry:'||eid,p->>'email','customer',jsonb_build_object('title','Your enquiry '||ref||' has been received. Our team will reply to you.','href','/contact'));
 return ref;
end $$;
-- Explicit grants: never leave default PUBLIC EXECUTE on security-definer functions.
revoke execute on all functions in schema public from public,anon,authenticated;
revoke execute on all functions in schema private from public,anon,authenticated;
grant execute on function public.has_role(public.admin_role[]) to anon,authenticated;
grant execute on function public.update_profile(jsonb),public.request_account_deletion(),public.create_ride_request(jsonb,uuid),public.set_request_status(uuid,text,text),public.save_trip(jsonb,uuid[],jsonb,uuid),public.send_quotation(jsonb),public.respond_quotation(uuid,boolean),public.confirm_trip(uuid),public.cancel_booking(uuid,text,boolean),public.progress_trip(uuid,text),public.record_payment(jsonb,uuid),public.record_payout(jsonb,uuid),public.customer_bookings(),public.mark_notifications(uuid) to authenticated;
grant execute on function public.claim_notifications(int),public.finish_notification(uuid,uuid,boolean,text),public.check_rate_limit(text,int,int),public.submit_enquiry(jsonb) to service_role;
-- Storage stays separate: published travel images versus private verification/payment documents.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('website-media','website-media',true,10485760,array['image/jpeg','image/png','image/webp']),
 ('driver-documents','driver-documents',false,10485760,array['application/pdf','image/jpeg','image/png']),
 ('payment-evidence','payment-evidence',false,5242880,array['application/pdf','image/jpeg','image/png']);
create policy media_public on storage.objects for select using(bucket_id='website-media');
create policy documents_admin on storage.objects for select to authenticated using((bucket_id='driver-documents' and public.has_role(array['owner','operations']::public.admin_role[])) or (bucket_id='payment-evidence' and public.has_role(array['owner','finance']::public.admin_role[])));
-- No direct browser upload/delete; authorized server endpoints use service credentials after role checks.
create index requests_customer_date on public.ride_requests(customer_id,created_at desc);
create index requests_compatibility on public.ride_requests(travel_date,status,pickup_town,destination_town);
create index booking_trip on public.trip_bookings(trip_id);
create index quotation_customer on public.quotations(customer_id,status);
create index payment_booking on public.payments(booking_id);
create index notification_recipient on public.notifications(recipient_id,created_at desc);
create index outbox_pending on public.notification_outbox(state,available_at);
create index content_public on public.content_entries(kind,status,sort_order);
alter publication supabase_realtime add table public.notifications;
commit;
