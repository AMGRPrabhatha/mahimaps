import EmbeddedPostgres from 'embedded-postgres';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
// Fresh local scratch cluster only. No production connection argument is accepted.
const directory=await fs.mkdtemp(path.join(os.tmpdir(),'mahimaps-db-test-'));const pg=new EmbeddedPostgres({databaseDir:directory,user:'postgres',password:'local-test-only',port:55439,initdbFlags:['--encoding=UTF8'],persistent:true,autoRehydrateSymlinks:true,onLog:()=>{},onError:()=>{}});let client,passed=0;
async function test(name,fn){await fn();passed++;console.log('PASS '+name)}
try{
 await pg.initialise();await pg.start();client=pg.getPgClient();await client.connect();
 await client.query(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,phone text,phone_change text,email_confirmed_at timestamptz,phone_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;grant usage on schema auth to anon,authenticated,service_role;grant execute on all functions in schema auth to anon,authenticated,service_role;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;create publication supabase_realtime;`);
 const grantRepair='202612100027_explicit_cms_service_grants.sql';
 let grantRepairSql;
 // The scratch roles start with no Supabase platform default table grants.
 await client.query('alter default privileges for role postgres revoke all on tables from anon, authenticated, service_role');
 for(const file of(await fs.readdir('supabase/migrations')).sort()){
   const sql=await fs.readFile('supabase/migrations/'+file,'utf8');
   if(file===grantRepair){
     grantRepairSql=sql;
     await test('no automatic service-role grants before 027',async()=>{
       for(const table of ['content_entries','media_assets','site_settings']){
         const {rows:[priv]}=await client.query("select has_any_column_privilege('service_role',$1,'SELECT') as can_select, has_any_column_privilege('service_role',$1,'INSERT') as can_insert",['public.'+table]);
         assert.deepEqual(priv,{can_select:false,can_insert:false});
       }
     });
   }
   await client.query(sql);console.log('APPLIED '+file);
 }
 assert.ok(grantRepairSql,'Expected additive CMS service permissions migration');
 const[owner,a,b,c,support,finance,content]=Array.from({length:7},()=>randomUUID());
 await client.query("insert into auth.users(id,email,email_confirmed_at) select x::uuid,x||'@example.test',now() from unnest($1::text[]) x",[[owner,a,b,c,support,finance,content]]);await client.query("insert into public.admin_profiles(id,role) values($1,'owner'),($2,'support'),($3,'finance'),($4,'content')",[owner,support,finance,content]);
 await client.query("update public.profiles set full_name='Isolated test customer'");
 const as=async(id,aal='aal1',role='authenticated')=>{await client.query('reset role');await client.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,aal,role})]);await client.query('set role '+role)};
 const rpc=async(name,args=[]) => (await client.query(`select to_jsonb(public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')})) result`,name==='save_trip'?args.map((a,i)=>i===2?JSON.stringify(a):a):args)).rows[0]?.result;
 const denied=fn=>assert.rejects(fn);
 await test('verified email customer completes only their blank name and repeat is a no-op',async()=>{
   await client.query('reset role');
   const [subject,other]=[randomUUID(),randomUUID()];
   await client.query("insert into auth.users(id,email,email_confirmed_at) values($1,'onboarding@example.test',now()),($2,'onboarding-other@example.test',now())",[subject,other]);
   await client.query("update public.profiles set country='Sri Lanka', whatsapp='+94770000000',notification_method='sms' where id=$1",[subject]);
   await as(subject);
   await denied(()=>rpc('complete_customer_profile',['   ']));
   await denied(()=>rpc('complete_customer_profile',['A'.repeat(151)]));
   assert.equal((await client.query('select full_name from public.profiles where id=$1',[subject])).rows[0].full_name,'');
   await rpc('complete_customer_profile',['   පරීක්ෂණ මගියා   ']);
   await rpc('complete_customer_profile',['Do not overwrite']);
   const {rows:[saved]}=await client.query('select full_name,email,phone,country,whatsapp,notification_method from public.profiles where id=$1',[subject]);
   assert.deepEqual(saved,{full_name:'පරීක්ෂණ මගියා',email:'onboarding@example.test',phone:null,country:'Sri Lanka',whatsapp:'+94770000000',notification_method:'sms'});
   await as(other);
   assert.equal((await client.query('select full_name from public.profiles where id=$1',[other])).rows[0].full_name,'');
   await rpc('complete_customer_profile',['Second Customer']);
   await as(subject);
   assert.equal((await client.query('select full_name from public.profiles where id=$1',[subject])).rows[0].full_name,'පරීක්ෂණ මගියා');
 });
 await test('confirmed contact and an owned profile remain required for name completion',async()=>{
   await client.query('reset role');
   const [verifiedPhone,unverified,missing]=[randomUUID(),randomUUID(),randomUUID()];
   await client.query("insert into auth.users(id,phone,phone_confirmed_at) values($1,'+94770000010',now())",[verifiedPhone]);
   await client.query("insert into auth.users(id,email,email_confirmed_at) values($1,'unverified-name@example.test',null),($2,'missing-name-profile@example.test',now())",[unverified,missing]);
   await client.query('delete from public.profiles where id=$1',[missing]);
   await as(unverified);
   await denied(()=>rpc('complete_customer_profile',['Unverified Customer']));
   assert.equal((await client.query('select full_name from public.profiles where id=$1',[unverified])).rows[0].full_name,'');
   await as(missing);
   await denied(()=>rpc('complete_customer_profile',['Missing Profile']));
   await as(verifiedPhone);
   await rpc('complete_customer_profile',['Verified Phone Customer']);
   assert.equal((await client.query('select full_name from public.profiles where id=$1',[verifiedPhone])).rows[0].full_name,'Verified Phone Customer');
 });
 await test('anonymous customer records denied',async()=>{await as(null,'aal1','anon');await denied(()=>client.query('select * from public.profiles'))});
 await test('admin requires AAL2',async()=>{await as(owner);await denied(()=>rpc('manage_record',['drivers',{full_name:'Driver',phone:'+94770000000'},null]))});
 await as(owner,'aal2');const driver=await rpc('manage_record',['drivers',{full_name:'Test Driver',phone:'+94770000000',verified:true,active:true,licence_expiry:'2030-12-31'},null]);const vehicle=await rpc('manage_record',['vehicles',{driver_id:driver,category:'car',make_model:'Test car',registration:'TEST-001',passenger_capacity:3,small_luggage_capacity:3,large_luggage_capacity:0,child_seats:0,insurance_expiry:'2030-12-31',verified:true,active:true},null]);
 const date='2027-12-15',ids=[];for(const[id,town,time]of[[a,'Unawatuna','08:00'],[b,'Mirissa','08:30'],[c,'Matara','09:00']]){await as(id);const p={kind:'shared',pickup_town:town,pickup_address:'PRIVATE HOTEL '+town,destination_town:'Udawalawe',dropoff_address:'PRIVATE DESTINATION',travel_date:date,pickup_time:time,flexible:false,adults:1,children:0,small_luggage:1,large_luggage:0,child_seats:0,accessibility:'',notes:'',shared_consent:true,terms:true,terms_version:'2026-12-v1'};const idem=randomUUID(),r=await rpc('create_ride_request',[p,idem]);assert.equal(r.id,(await rpc('create_ride_request',[p,idem])).id);ids.push(r.id)}
 await test('three independent idempotent requests',async()=>assert.equal(ids.length,3));
 await test('cross-customer request isolation',async()=>{await as(a);assert.equal((await client.query('select * from public.ride_requests where id=$1',[ids[1]])).rowCount,0)});
 await test('customer price and role manipulation denied',async()=>{await denied(()=>rpc('set_admin_role',[a,'owner',true]));await denied(()=>client.query('update public.quotations set price_minor=1'))});
 await test('support cannot read private finance',async()=>{await as(support,'aal2');assert.equal((await client.query('select * from public.trip_finances')).rowCount,0)});
 await as(owner,'aal2');const input={kind:'shared',driver_id:driver,vehicle_id:vehicle,departure_at:date+'T08:00:00+05:30',arrival_at:date+'T12:00:00+05:30'};const stops=ids.map((id,i)=>({request_id:id,position:i,kind:'pickup',arrival_at:date+['T08:00:00+05:30','T08:30:00+05:30','T09:00:00+05:30'][i]})).concat(ids.map((id,i)=>({request_id:id,position:i+3,kind:'dropoff',arrival_at:date+'T12:00:00+05:30'})));
 await test('pickup before drop-off enforced',async()=>{const bad=stops.map(s=>({...s}));bad[0].position=5;bad[5].position=0;await denied(()=>rpc('save_trip',[input,ids,bad,null]))});
 const tid=await rpc('save_trip',[input,ids,stops,null]);await test('one trip six ordered stops',async()=>assert.equal((await client.query('select * from public.trip_stops where trip_id=$1',[tid])).rowCount,6));
 await test('duplicate active assignment denied',()=>denied(()=>rpc('save_trip',[input,ids,stops,null])));
 const quotes=[];for(let i=0;i<3;i++)quotes.push(await rpc('send_quotation',[{request_id:ids[i],price_minor:[450000,450000,400000][i],currency:'LKR',valid_until:'2027-12-14T23:00:00+05:30',included:'Driver and vehicle',fees:'None',terms:'Test fixture terms',notes:'Test only'}]));
 await test('trip requires every customer acceptance',()=>denied(()=>rpc('confirm_trip',[tid])));
 await test('cross-customer acceptance denied',async()=>{await as(a);await denied(()=>rpc('respond_quotation',[quotes[1],true]))});
 const bookings=[];for(let i=0;i<3;i++){await as([a,b,c][i]);const bid=await rpc('respond_quotation',[quotes[i],true]);assert.equal(bid,await rpc('respond_quotation',[quotes[i],true]));bookings.push(bid)}
 await as(owner,'aal2');await rpc('manage_record',['vehicles',{passenger_capacity:2},vehicle]);await test('route segment capacity enforced',()=>denied(()=>rpc('confirm_trip',[tid])));await rpc('manage_record',['vehicles',{passenger_capacity:3,small_luggage_capacity:2},vehicle]);await test('luggage capacity enforced',()=>denied(()=>rpc('confirm_trip',[tid])));await rpc('manage_record',['vehicles',{small_luggage_capacity:3},vehicle]);await rpc('confirm_trip',[tid]);
 await test('all independent bookings confirmed',async()=>assert.equal((await client.query("select * from public.trip_bookings where trip_id=$1 and status='confirmed'",[tid])).rowCount,3));
 await test('confirmed resources cannot change silently',()=>denied(()=>rpc('manage_record',['drivers',{full_name:'Changed'},driver])));
 await test('safe customer DTO contains own price only',async()=>{await as(a);const data=await rpc('customer_bookings');assert.equal(data.length,1);assert.equal(data[0].journey.price_minor,450000);assert.equal(data[0].driver.name,'Test Driver');assert.ok(!JSON.stringify(data).includes('licence_number'));assert.ok(!JSON.stringify(data).includes('driver_cost'));assert.ok(!JSON.stringify(data).includes(ids[1]))});
 await test('trip manifest and directory private',async()=>{assert.equal((await client.query('select * from public.trips')).rowCount,0);assert.equal((await client.query('select * from public.drivers')).rowCount,0)});
 await as(finance,'aal2');await rpc('save_finances',[tid,{currency:'LKR',driver_cost_minor:1000000,other_cost_minor:0,commission_method:'manual',commission_value:0}]);const payment={booking_id:bookings[0],amount_minor:450000,currency:'LKR',kind:'payment',method:'cash',reference:'TEST-ONLY'},idem=randomUUID();await rpc('record_payment',[payment,idem]);
 await test('payments idempotent and overpayment denied',async()=>{await rpc('record_payment',[payment,idem]);assert.equal((await client.query('select count(*) from public.payments')).rows[0].count,'1');await denied(()=>rpc('record_payment',[payment,randomUUID()]))});
 await test('LKR 3000 estimated margin calculation',async()=>{const r=(await rpc('financial_report'))[0];assert.equal(Number(r.expected_revenue_minor)-Number(r.driver_cost_minor)-Number(r.other_cost_minor),300000)});
 await as(a);await rpc('cancel_booking',[bookings[0],'Travel plans changed',false]);await as(owner,'aal2');await rpc('cancel_booking',[bookings[0],'Travel plans changed',true]);
 await test('one cancellation preserves others and flags trip',async()=>{assert.equal((await client.query("select * from public.trip_bookings where trip_id=$1 and status='confirmed'",[tid])).rowCount,2);assert.equal((await client.query('select needs_review from public.trips where id=$1',[tid])).rows[0].needs_review,true)});
 await test('audit and status histories persist',async()=>{assert.ok((await client.query('select * from public.booking_status_history')).rowCount>10);assert.ok((await client.query('select * from public.audit_logs')).rowCount>10)});
 await test('notification request acknowledgements deduplicated',async()=>assert.equal((await client.query("select count(*) from public.notification_outbox where dedupe_key like 'request:%'")).rows[0].count,'3'));
 await test('content role cannot manage drivers',async()=>{await as(content,'aal2');await denied(()=>rpc('manage_record',['drivers',{full_name:'Intruder'},null]))});
 await test('draft content invisible to anonymous',async()=>{await rpc('manage_record',['content_entries',{kind:'page',slug:'security-test',title:'Draft',summary:'Test',body:[],status:'draft'},null]);await as(null,'aal1','anon');assert.equal((await client.query("select * from public.content_entries where slug='security-test'")).rowCount,0)});

 await test('all API tables have row-level security enabled',async()=>{await client.query('reset role');const r=await client.query("select count(*) from pg_tables where schemaname='public' and not rowsecurity");assert.equal(r.rows[0].count,'0')});
 await test('customer cannot invoke notification delivery worker',async()=>{await as(a);await denied(()=>rpc('claim_notifications',[20]))});
 await test('two workers cannot claim the same outbox jobs',async()=>{const second=pg.getPgClient();await second.connect();try{await as(null,'aal1','service_role');await second.query('set role service_role');const[one,two]=await Promise.all([client.query('select to_jsonb(public.claim_notifications(10)) as result'),second.query('select to_jsonb(public.claim_notifications(10)) as result')]);const firstIds=new Set(one.rows.map(r=>r.result.id));for(const r of two.rows)assert.ok(!firstIds.has(r.result.id))}finally{await second.end()}});
 await as(owner,'aal2');
 await test('owner cannot remove their own owner role',()=>denied(()=>rpc('set_admin_role',[owner,'finance',false])));
 await test('unsafe WhatsApp invite rejected by database',()=>denied(()=>rpc('save_setting',['driver_community',{enabled:true,url:'https://evil.test/invite'},true])));
 await test('published content is anonymous-readable after publication',async()=>{await as(content,'aal2');const contentId=await rpc('manage_record',['content_entries',{kind:'page',slug:'published-test',title:'Published',summary:'Test',body:[],status:'published'},null]);await as(null,'aal1','anon');assert.equal((await client.query('select id from public.content_entries where id=$1',[contentId])).rowCount,1)});
 // Build another accepted booking on the same driver/vehicle/time to exercise the database exclusion constraint.
 await as(a);const conflictRequest=await rpc('create_ride_request',[{kind:'shared',pickup_town:'Galle',pickup_address:'Test pickup',destination_town:'Udawalawe',dropoff_address:'Test dropoff',travel_date:date,pickup_time:'08:00',flexible:false,adults:1,children:0,small_luggage:0,large_luggage:0,child_seats:0,accessibility:'',notes:'',shared_consent:true,terms:true,terms_version:'2026-12-v1'},randomUUID()]);
 const conflictStops=[{request_id:conflictRequest.id,position:0,kind:'pickup',arrival_at:date+'T08:00:00+05:30'},{request_id:conflictRequest.id,position:1,kind:'dropoff',arrival_at:date+'T12:00:00+05:30'}];
 await as(owner,'aal2');const conflictTrip=await rpc('save_trip',[input,[conflictRequest.id],conflictStops,null]);const conflictQuote=await rpc('send_quotation',[{request_id:conflictRequest.id,price_minor:100000,currency:'LKR',valid_until:'2027-12-14T23:00:00+05:30',included:'Test',terms:'Test',fees:'',notes:''}]);await as(a);await rpc('respond_quotation',[conflictQuote,true]);await as(owner,'aal2');await test('overlapping confirmed driver and vehicle prevented',()=>denied(()=>rpc('confirm_trip',[conflictTrip])));
 await test('accepted quotation revision requires new acceptance',async()=>{await rpc('revise_accepted_quotation',[conflictQuote,'Customer requested revised journey']);await as(a);await denied(()=>rpc('respond_quotation',[conflictQuote,true]));await as(owner,'aal2')});
 const newQuote=await rpc('send_quotation',[{request_id:conflictRequest.id,price_minor:120000,currency:'LKR',valid_until:'2027-12-14T23:00:00+05:30',included:'Test',terms:'New test terms',fees:'',notes:''}]);
 await test('expired quotation cannot be accepted',async()=>{await client.query('reset role');await client.query("update public.quotations set valid_until=now()-interval '1 minute' where id=$1",[newQuote]);await as(a);await denied(()=>rpc('respond_quotation',[newQuote,true]))});

 await as(owner,'aal2');
 await test('redirects prevent loops, chains and private-path rewrites',async()=>{await rpc('save_redirect',['/old-travel','/tours']);await denied(()=>rpc('save_redirect',['/tours','/gallery']));await denied(()=>rpc('save_redirect',['/account','/tours']))});
 await test('media reference replacement and archive protection',async()=>{const oldMedia=await rpc('manage_record',['media_assets',{path:'test/old.jpg',url:'/assets/test-old.jpg',title:'Old test image',alt:'Old',bytes:100,published:true},null]);const newMedia=await rpc('manage_record',['media_assets',{path:'test/new.jpg',url:'/assets/test-new.jpg',title:'New test image',alt:'New',bytes:100,published:false},null]);const pageId=await rpc('manage_record',['content_entries',{kind:'page',slug:'media-test',title:'Media',summary:'Test only',body:[],image_url:'/assets/test-old.jpg',status:'draft'},null]);await denied(()=>rpc('archive_media',[oldMedia]));await rpc('replace_media',[oldMedia,newMedia]);assert.equal((await client.query('select image_url from public.content_entries where id=$1',[pageId])).rows[0].image_url,'/assets/test-new.jpg');await denied(()=>rpc('manage_record',['content_entries',{image_url:'/assets/test-old.jpg'},pageId]));await denied(()=>rpc('archive_media',[newMedia]));await rpc('manage_record',['content_entries',{image_url:null},pageId]);assert.equal((await rpc('archive_media',[newMedia])).stored,true)});
 await test('fixed and percentage commission targets use exact SQL arithmetic',async()=>{await as(finance,'aal2');await rpc('save_finances',[tid,{currency:'LKR',driver_cost_minor:1000000,other_cost_minor:0,commission_method:'fixed',commission_value:150000}]);assert.equal(Number((await rpc('financial_report')).find(r=>r.id===tid).target_commission_minor),150000);await rpc('save_finances',[tid,{currency:'LKR',driver_cost_minor:1000000,other_cost_minor:0,commission_method:'percentage',commission_value:10}]);assert.equal(Number((await rpc('financial_report')).find(r=>r.id===tid).target_commission_minor),100000)});
 await test('confirmed revisions preserve cancelled bookings and require fresh approval',async()=>{await as(owner,'aal2');await rpc('reopen_trip_for_revision',[tid,'Remaining passengers require revised pickup arrangements']);const statuses=(await client.query('select id,status from public.trip_bookings where trip_id=$1',[tid])).rows;assert.equal(statuses.find(r=>r.id===bookings[0]).status,'cancelled');assert.equal(statuses.filter(r=>r.status==='awaiting_acceptance').length,2);assert.equal((await client.query('select snapshot from public.quotations where id=$1',[quotes[1]])).rows[0].snapshot.price_minor,450000);await denied(()=>rpc('confirm_trip',[tid]))});
 await test('explicit whole-trip cancellation updates remaining bookings',async()=>{await as(owner,'aal2');await rpc('cancel_trip',[tid,'Driver unavailable, customer support handling refunds']);assert.equal((await client.query("select status from public.trips where id=$1",[tid])).rows[0].status,'cancelled');assert.equal((await client.query("select count(*) from public.trip_bookings where trip_id=$1 and status<>'cancelled'",[tid])).rows[0].count,'0')});

 await test('direct request RPC enforces accepted terms',async()=>{await as(a);await denied(()=>rpc('create_ride_request',[{terms:false},randomUUID()]))});
 await test('exact unread counts include records beyond a notification page',async()=>{await client.query('reset role');await client.query("insert into public.notifications(recipient_id,audience,title,href) select $1,'customer','Isolated count test','/account' from generate_series(1,120)",[a]);await as(a);const before=Number(await rpc('unread_notification_count'));assert.ok(before>=120);await rpc('mark_notifications',[null]);assert.equal(Number(await rpc('unread_notification_count')),0)});
 await test('finance selectors expose trip labels but no private manifest',async()=>{await as(finance,'aal2');const options=await rpc('admin_options',['trips','',null]);assert.ok(options.length);assert.deepEqual(Object.keys(options[0]).sort(),['id','label']);await denied(()=>rpc('admin_options',['drivers','',null]))});
 await test('dashboard financial and operational statistics remain role separated',async()=>{await as(finance,'aal2');const report=await rpc('dashboard_analytics',[null,null]);assert.ok(Array.isArray(report.finances));assert.equal(report.metrics,undefined);await as(support,'aal2');const operational=await rpc('dashboard_analytics',[null,null]);assert.ok(operational.metrics);assert.deepEqual(operational.finances,[])});
 await test('ledger idempotency rejects changed payloads',async()=>{await as(finance,'aal2');await denied(()=>rpc('record_payment',[{...payment,amount_minor:1},idem]))});
 await test('private buckets allow sanitized WebP uploads with matching 4MB limits',async()=>{await client.query('reset role');const buckets=await client.query("select allowed_mime_types,file_size_limit from storage.buckets where id in('driver-documents','payment-evidence')");assert.equal(buckets.rowCount,2);for(const row of buckets.rows){assert.ok(row.allowed_mime_types.includes('image/webp'));assert.equal(Number(row.file_size_limit),4194304)}});
 await test('content managers cannot publish unapproved legal policies',async()=>{await as(content,'aal2');await denied(()=>rpc('manage_record',['content_entries',{kind:'page',slug:'privacy-policy',title:'Test draft policy',summary:'Not a legal claim',body:[],status:'published'},null]))});
 await test('homepage composition validates unique sections and publishes settings without redeploy',async()=>{await as(content,'aal2');const sections=['intro','destinations','how_it_works','tours','routes','services','testimonials','gallery','faq','contact'].map(key=>({key,enabled:true,heading:'',description:''}));await rpc('save_setting',['homepage_sections',{sections},true]);await denied(()=>rpc('save_setting',['homepage_sections',{sections:[...sections.slice(1),sections[1]]},true]));await as(null,'aal1','anon');const row=await client.query("select value from public.site_settings where key='homepage_sections'");assert.equal(row.rows[0].value.sections.length,10)});
 await test('draft and superseded unsent quotations remain private',async()=>{await as(owner,'aal2');await rpc('withdraw_quotation',[newQuote,'Preparing an isolated draft']);const payload={request_id:conflictRequest.id,price_minor:125000,currency:'LKR',valid_until:'2027-12-14T23:00:00+05:30',included:'Test',terms:'Test',fees:'',notes:''};const first=await rpc('save_quotation_draft',[payload]);const second=await rpc('save_quotation_draft',[payload]);await as(a);assert.equal((await client.query('select id from public.quotations where id=any($1::uuid[])',[[first,second]])).rowCount,0);await as(owner,'aal2');await rpc('publish_quotation',[second]);await as(a);assert.equal((await client.query('select id from public.quotations where id=$1',[second])).rowCount,1)});
 await test('failed external delivery leaves the request persisted and supports audited owner retry',async()=>{await client.query('reset role');await client.query("update public.notification_outbox set state='pending',attempts=0,available_at=now(),lease_until=null,lease_token=null,created_at=now()-interval '1 minute' where dedupe_key=$1",['request:'+ids[0]]);await as(null,'aal1','service_role');const jobs=(await client.query("select to_jsonb(c) as job from public.claim_intake_email_notifications(now()-interval '1 hour',4) c")).rows;const job=jobs.find(row=>row.job.dedupe_key==='request:'+ids[0])?.job;assert.ok(job);await rpc('finalize_delivery',[job.id,job.lease_token,false,'permanent_email_422']);await as(owner,'aal2');assert.equal((await client.query('select state from public.notification_outbox where id=$1',[job.id])).rows[0].state,'failed');assert.equal((await client.query('select id from public.ride_requests where id=$1',[ids[0]])).rowCount,1);await rpc('retry_notification',[job.id]);assert.equal((await client.query('select state from public.notification_outbox where id=$1',[job.id])).rows[0].state,'pending')});
 await test('concurrent assignments serialize on one independent request',async()=>{await as(b);const request=await rpc('create_ride_request',[{kind:'shared',pickup_town:'Mirissa',pickup_address:'Test',destination_town:'Udawalawe',dropoff_address:'Test',travel_date:date,pickup_time:'08:00',flexible:false,adults:1,children:0,small_luggage:0,large_luggage:0,child_seats:0,accessibility:'',notes:'',shared_consent:true,terms:true,terms_version:'2026-12-v1'},randomUUID()]);await as(owner,'aal2');const second=pg.getPgClient();await second.connect();try{await second.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:owner,aal:'aal2',role:'authenticated'})]);await second.query('set role authenticated');const stops=[{request_id:request.id,position:0,kind:'pickup',arrival_at:date+'T08:00:00+05:30'},{request_id:request.id,position:1,kind:'dropoff',arrival_at:date+'T12:00:00+05:30'}];const args=[input,[request.id],JSON.stringify(stops),null];const results=await Promise.allSettled([client.query('select public.save_trip($1,$2,$3,$4)',args),second.query('select public.save_trip($1,$2,$3,$4)',args)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.filter(r=>r.status==='rejected').length,1)}finally{await second.end()}});

 await test('phone profiles normalize provider digits without creating another profile',async()=>{await client.query('reset role');await client.query("update auth.users set phone='447700900123' where id=$1",[a]);assert.equal((await client.query('select phone from public.profiles where id=$1',[a])).rows[0].phone,'+447700900123');assert.equal((await client.query('select count(*) from public.profiles where id=$1',[a])).rows[0].count,'1')});
 await test('phone linking rejects existing and pending identities and cross-customer reservations',async()=>{await as(b);await denied(()=>rpc('begin_phone_link',['+447700900123']));await client.query('reset role');await client.query("update auth.users set phone_change='447700900124' where id=$1",[c]);await as(b);await denied(()=>rpc('begin_phone_link',['+447700900124']));await rpc('begin_phone_link',['+447700900125']);await rpc('verify_phone_link_reservation',['+447700900125']);await as(c);await denied(()=>rpc('begin_phone_link',['+447700900125']));await denied(()=>rpc('verify_phone_link_reservation',['+447700900125']))});
 await test('published custom slug changes preserve publication time and create permanent redirect',async()=>{await as(content,'aal2');const id=await rpc('save_content_entry',[{kind:'blog',slug:'first-published-slug',title:'Test article',summary:'Test',body:[],status:'published'},null]);const before=(await client.query('select published_at from public.content_entries where id=$1',[id])).rows[0].published_at;await rpc('save_content_entry',[{kind:'blog',slug:'updated-published-slug'},id]);assert.equal((await client.query('select published_at from public.content_entries where id=$1',[id])).rows[0].published_at.toISOString(),before.toISOString());assert.equal((await client.query("select destination from public.redirects where source='/blog/first-published-slug'")).rows[0].destination,'/blog/updated-published-slug')});

 await test('financial JSON preserves exact large integer amounts and sortable departure dates',async()=>{await client.query('reset role');assert.equal((await client.query(`select private.money_json('{"sum_minor":9007199254740993,"metrics":3}'::jsonb) as value`)).rows[0].value.sum_minor,'9007199254740993');await as(finance,'aal2');const reports=await rpc('financial_report');assert.equal(typeof reports[0].driver_cost_minor,'string');assert.ok(reports[0].departure_at)});

 // Exercise the same private validator used by confirm_trip with distinct compatible drop-offs.
 await as(a);const multiA=await rpc('create_ride_request',[{kind:'shared',pickup_town:'Galle',pickup_address:'Test',destination_town:'Udawalawe',dropoff_address:'Test A',travel_date:date,pickup_time:'08:00',flexible:true,earliest_time:'08:00',latest_time:'08:30',adults:1,children:1,small_luggage:0,large_luggage:0,child_seats:1,accessibility:'',notes:'',shared_consent:true,terms:true,terms_version:'2026-12-v1'},randomUUID()]);await as(b);const multiB=await rpc('create_ride_request',[{kind:'shared',pickup_town:'Matara',pickup_address:'Test',destination_town:'Wellawaya',dropoff_address:'Test B',travel_date:date,pickup_time:'08:30',flexible:false,adults:1,children:0,small_luggage:0,large_luggage:0,child_seats:0,accessibility:'',notes:'',shared_consent:true,terms:true,terms_version:'2026-12-v1'},randomUUID()]);await as(owner,'aal2');const multiStops=[{request_id:multiA.id,kind:'pickup',position:0,arrival_at:date+'T08:00:00+05:30'},{request_id:multiB.id,kind:'pickup',position:1,arrival_at:date+'T08:30:00+05:30'},{request_id:multiA.id,kind:'dropoff',position:2,arrival_at:date+'T11:00:00+05:30'},{request_id:multiB.id,kind:'dropoff',position:3,arrival_at:date+'T12:00:00+05:30'}];const multiTrip=await rpc('save_trip',[input,[multiA.id,multiB.id],multiStops,null]);await client.query('reset role');
 await test('child seats enforced by transactional confirmation validator',async()=>{await denied(()=>client.query('select private.validate_trip($1)',[multiTrip]));await client.query('update public.vehicles set child_seats=1 where id=$1',[vehicle])});
 await test('compatible distinct drop-offs retain their own independent stops',async()=>{await client.query('select private.validate_trip($1)',[multiTrip]);const towns=(await client.query("select town from public.trip_stops where trip_id=$1 and kind='dropoff' order by position",[multiTrip])).rows.map(r=>r.town);assert.deepEqual(towns,['Udawalawe','Wellawaya'])});
 await test('pickup outside approved flexible window fails database validation',async()=>{await client.query("update public.trip_stops set arrival_at=$1 where trip_id=$2 and position=0",[date+'T07:59:00+05:30',multiTrip]);await denied(()=>client.query('select private.validate_trip($1)',[multiTrip]));await client.query("update public.trip_stops set arrival_at=$1 where trip_id=$2 and position=0",[date+'T08:00:00+05:30',multiTrip])});
 await test('expired driver licence prevents confirmation validation',async()=>{await client.query("update public.drivers set licence_expiry='2020-01-01' where id=$1",[driver]);await denied(()=>client.query('select private.validate_trip($1)',[multiTrip]));await client.query("update public.drivers set licence_expiry='2030-12-31' where id=$1",[driver])});

 // Feedback uses synthetic new accounts and the same isolated transaction/role fixture.
 const [feedbackOwner, noProfileOwner] = Array.from({length:2},()=>randomUUID());
 await client.query('reset role');
 await client.query("insert into auth.users(id,email) select x::uuid,x||'@example.test' from unnest($1::text[]) x",[[feedbackOwner,noProfileOwner]]);
 await client.query("update public.profiles set full_name='Fictional Feedback Customer' where id=$1",[feedbackOwner]);
 const feedbackInput={public_name:'සඳුනි',comment:'We liked the calm journey and the thoughtful travel planning.',rating:5,consent:true};
 const permission={code:'42501'};
 const emptyFeedback={rows:[],count:0};
 let feedbackId;

 await test('feedback requires authenticated ownership and private raw storage',async()=>{
   await as(null,'aal1','anon');
   assert.deepEqual(await rpc('published_customer_feedback'),emptyFeedback);
   await assert.rejects(()=>rpc('customer_feedback_snapshot'),permission);
   await assert.rejects(()=>rpc('submit_customer_feedback',[feedbackInput]),permission);
   await assert.rejects(()=>rpc('admin_customer_feedback'),permission);
   await assert.rejects(()=>client.query('select * from private.customer_feedback'),permission);
   await as(feedbackOwner);
   await assert.rejects(()=>client.query('select * from private.customer_feedback'),permission);
   assert.deepEqual(await rpc('customer_feedback_snapshot'),{ready:true,deletion_pending:false,feedback:null});
 });

 await test('feedback requires completed profile, strict consent, bounded input, and no contact details',async()=>{
   await as(noProfileOwner);
   assert.deepEqual(await rpc('customer_feedback_snapshot'),{ready:false,deletion_pending:false,feedback:null});
   await denied(()=>rpc('submit_customer_feedback',[feedbackInput]));
   await as(feedbackOwner);
   for(const patch of [
     {consent:'true'},{consent:false},{consent:null},{status:'approved'},
     {rating:3.5},{rating:0},{rating:6},{rating:'5'}, {rating:null},
     {public_name:'Traveler 7'},{public_name:'சிவா௭'},{public_name:'سارا٢'},{public_name:'Traveler９'},{public_name:'Traveler𝟵'},{public_name:'Traveler෭'},
     {public_name:'@Traveler'},{public_name:'<Traveler>'},{public_name:'..'},{public_name:'A'.repeat(41)},
     {comment:'too short'},{comment:'X'.repeat(701)},
     {comment:'A fictional report. Contact sample@example.test for correspondence.'},
     {comment:'A fictional report. Please visit www.example.test for more information.'},
     {comment:'A fictional report. Reach this sample number +1 (202) 555 0191.'}
   ]) await denied(()=>rpc('submit_customer_feedback',[{...feedbackInput,...patch}]));
   assert.equal((await rpc('customer_feedback_snapshot')).feedback,null);
 });

 await test('feedback enters pending with one active submission and private status',async()=>{
   await as(feedbackOwner);
   await rpc('submit_customer_feedback',[{...feedbackInput,public_name:'  '+feedbackInput.public_name+'  ',comment:'  '+feedbackInput.comment+'  '}]);
   const snapshot=await rpc('customer_feedback_snapshot');
   assert.equal(snapshot.feedback.status,'pending');
   assert.equal(snapshot.feedback.revision,1);
   assert.equal(snapshot.feedback.public_name,feedbackInput.public_name);
   assert.equal(snapshot.feedback.comment,feedbackInput.comment);
   assert.equal(snapshot.feedback.published_at,null);
   assert.deepEqual(Object.keys(snapshot.feedback).sort(),['comment','public_name','published_at','rating','revision','status','submitted_at','updated_at'].sort());
   await denied(()=>rpc('submit_customer_feedback',[feedbackInput]));
   await as(noProfileOwner);
   assert.equal((await rpc('customer_feedback_snapshot')).feedback,null);
   await denied(()=>rpc('withdraw_customer_feedback',[1]));
   await as(null,'aal1','anon');
   assert.deepEqual(await rpc('published_customer_feedback'),emptyFeedback);
 });

 await test('feedback moderation requires allowed role with MFA and valid revision',async()=>{
   await as(content,'aal2');
   const pending=await rpc('admin_customer_feedback');
   assert.equal(pending.count,1);
   assert.equal(pending.rows[0].status,'pending');
   assert.deepEqual(Object.keys(pending.rows[0]).sort(),['id','public_name','comment','rating','status','revision','submitted_at','updated_at','published_at'].sort());
   feedbackId=pending.rows[0].id;
   for(const [actor,aal] of [[content,'aal1'],[support,'aal2'],[finance,'aal2'],[feedbackOwner,'aal2']]){
     await as(actor,aal);
     await assert.rejects(()=>rpc('admin_customer_feedback'),permission);
     await assert.rejects(()=>rpc('moderate_customer_feedback',[feedbackId,1,'approve']),permission);
   }
   await as(owner,'aal2');
   await denied(()=>rpc('moderate_customer_feedback',[feedbackId,2,'approve']));
   await denied(()=>rpc('moderate_customer_feedback',[feedbackId,1,'unpublish']));
   assert.equal((await rpc('admin_customer_feedback')).count,1);
 });

 await test('only consented and approved feedback becomes public with an exact safe projection',async()=>{
   await as(content,'aal2');
   await rpc('moderate_customer_feedback',[feedbackId,1,'approve']);
   assert.equal((await rpc('admin_customer_feedback',['approved',1])).count,1);
   await as(feedbackOwner);
   const snapshot=await rpc('customer_feedback_snapshot');
   assert.equal(snapshot.feedback.status,'approved');
   assert.ok(snapshot.feedback.published_at);
   await as(null,'aal1','anon');
   assert.deepEqual(await rpc('published_customer_feedback'),{
     rows:[{id:feedbackId,public_name:feedbackInput.public_name,comment:feedbackInput.comment,rating:feedbackInput.rating}],count:1
   });
   assert.deepEqual(await rpc('published_customer_feedback',[2]),{rows:[],count:1});
 });

 await test('feedback unpublishes immediately and resubmission needs a new moderation decision',async()=>{
   await as(owner,'aal2');
   await denied(()=>rpc('moderate_customer_feedback',[feedbackId,1,'reject']));
   await rpc('moderate_customer_feedback',[feedbackId,1,'unpublish']);
   await as(null,'aal1','anon');
   assert.deepEqual(await rpc('published_customer_feedback'),emptyFeedback);
   await as(feedbackOwner);
   assert.equal((await rpc('customer_feedback_snapshot')).feedback.status,'unpublished');
   await rpc('submit_customer_feedback',[{...feedbackInput,public_name:'காவியா',rating:4}]);
   const next=(await rpc('customer_feedback_snapshot')).feedback;
   assert.equal(next.status,'pending'); assert.equal(next.revision,2); assert.equal(next.public_name,'காவியா'); assert.equal(next.published_at,null);
   await denied(()=>rpc('withdraw_customer_feedback',[1]));
   await as(owner,'aal2');
   await denied(()=>rpc('moderate_customer_feedback',[feedbackId,1,'approve']));
   await rpc('moderate_customer_feedback',[feedbackId,2,'reject']);
   assert.equal((await rpc('admin_customer_feedback',['rejected',1])).count,1);
   await as(feedbackOwner);
   assert.equal((await rpc('customer_feedback_snapshot')).feedback.status,'rejected');
   await as(null,'aal1','anon');
   assert.deepEqual(await rpc('published_customer_feedback'),emptyFeedback);
 });

 await test('customer withdrawal and account deletion both remove or prevent publication',async()=>{
   await as(feedbackOwner);
   await rpc('submit_customer_feedback',[{...feedbackInput,public_name:'Élodie'}]);
   assert.equal((await rpc('customer_feedback_snapshot')).feedback.public_name,'Élodie');
   await rpc('withdraw_customer_feedback',[3]);
   assert.equal((await rpc('customer_feedback_snapshot')).feedback.status,'withdrawn');
   await rpc('submit_customer_feedback',[{...feedbackInput,public_name:'Jose\u0301'}]);
   assert.equal((await rpc('customer_feedback_snapshot')).feedback.public_name,'Jose\u0301');
   await as(content,'aal2');
   await rpc('moderate_customer_feedback',[feedbackId,4,'approve']);
   await as(feedbackOwner);
   await rpc('request_account_deletion');
   const sealed=await rpc('customer_feedback_snapshot');
   assert.equal(sealed.ready,false); assert.equal(sealed.deletion_pending,true);
   assert.equal(sealed.feedback.status,'withdrawn'); assert.equal(sealed.feedback.published_at,null);
   await denied(()=>rpc('submit_customer_feedback',[feedbackInput]));
   await as(content,'aal2');
   await denied(()=>rpc('moderate_customer_feedback',[feedbackId,4,'approve']));
   await as(null,'aal1','anon');
   assert.deepEqual(await rpc('published_customer_feedback'),emptyFeedback);
   await as(owner,'aal2');
   const aud=(await client.query("select action,actor_id,record_id from public.audit_logs where table_name='customer_feedback' and record_id=$1",[feedbackId])).rows;
   assert.ok(aud.some(r=>r.actor_id===content&&r.action==='approve_feedback'));
   assert.ok(aud.some(r=>r.actor_id===feedbackOwner&&r.action==='withdraw_feedback_for_deletion'));
 });

 await test('feedback pagination is stable and capped for anonymous and moderation views',async()=>{
   await client.query('reset role');
   const synthetic=Array.from({length:21},()=>randomUUID());
   await client.query("insert into auth.users(id,email) select x::uuid,x||'@example.test' from unnest($1::text[]) x",[synthetic]);
   await client.query("update public.profiles set full_name='Fictional Paging Customer' where id=any($1::uuid[])",[synthetic]);
   for(const id of synthetic){await as(id);await rpc('submit_customer_feedback',[feedbackInput]);}
   await as(owner,'aal2');
   const page1=await rpc('admin_customer_feedback',['pending',1]),page2=await rpc('admin_customer_feedback',['pending',2]);
   assert.equal(page1.count,21);assert.equal(page1.rows.length,20);
   assert.equal(page2.count,21);assert.equal(page2.rows.length,1);
   assert.equal(new Set([...page1.rows,...page2.rows].map(r=>r.id)).size,21);
   const ordered=[];
   for(const item of [...page1.rows,...page2.rows]){
     await rpc('moderate_customer_feedback',[item.id,1,'approve']);
     ordered.unshift(item.id);
   }
   await as(null,'aal1','anon');
   const public1=await rpc('published_customer_feedback',[1]), public2=await rpc('published_customer_feedback',[2]), public4=await rpc('published_customer_feedback',[4]);
   assert.equal(public1.count,21);assert.equal(public2.count,21);assert.equal(public4.count,21);
   assert.deepEqual(public1.rows.map(r=>r.id),ordered.slice(0,6));
   assert.deepEqual(public2.rows.map(r=>r.id),ordered.slice(6,12));
   assert.deepEqual(public4.rows.map(r=>r.id),ordered.slice(18,21));
   await denied(()=>rpc('published_customer_feedback',[0]));
 });

 // Synthetic fixtures exercise the exact SQL privileges used by the server,
 // without contacting a Supabase instance or running the content importer.
 await test('027 signed-draft read uses service SELECT without exposing drafts to guests',async()=>{
   await as(content,'aal2');
   const draft=await rpc('save_content_entry',[{kind:'blog',slug:'grant-test-draft',title:'Draft grant fixture',summary:'Not publicly visible',body:[],status:'draft'},null]);
   const readDraft=()=>client.query('select title,summary,body,image_url,image_alt,status from public.content_entries where id=$1',[draft]);
   await as(null,'aal1','anon');assert.equal((await readDraft()).rowCount,0);
   await as(a);assert.equal((await readDraft()).rowCount,0);
   await as(content,'aal2');assert.equal((await readDraft()).rowCount,1);
   await as(null,'aal1','service_role');
   const preview=await readDraft();assert.equal(preview.rowCount,1);assert.equal(preview.rows[0].status,'draft');
 });
 await test('027 synthetic importer can insert, ignore duplicates and count only as intended',async()=>{
   await as(null,'aal1','service_role');
   const contentInsert=title=>client.query("insert into public.content_entries(kind,slug,title,summary,body,image_url,image_alt,category,metadata,status,sort_order,published_at) values('tour','grant-fixture-tour',$1,'Fictional journey','[]','/assets/images/fixture.webp','Fictional illustration','Tour','{}','published',0,now()) on conflict (kind,slug) do nothing",[title]);
   const mediaInsert=title=>client.query("insert into public.media_assets(path,url,title,alt,caption,category,published,sort_order,bytes) values('legacy/grant-fixture.webp','/assets/images/fixture.webp',$1,'Fictional illustration','','travel',true,0,1024) on conflict (path) do nothing",[title]);
   const settingInsert=value=>client.query("insert into public.site_settings(key,value,public) values('grant_fixture_setting',$1::jsonb,false) on conflict (key) do nothing",[value]);
   assert.equal((await contentInsert('Fictional tour')).rowCount,1);assert.equal((await contentInsert('Do not replace')).rowCount,0);
   assert.equal((await mediaInsert('Fictional image')).rowCount,1);assert.equal((await mediaInsert('Do not replace')).rowCount,0);
   assert.equal((await settingInsert({fictional:1})).rowCount,1);assert.equal((await settingInsert({fictional:2})).rowCount,0);
   for(const [table,lookup,key,expected] of [['content_entries','slug','grant-fixture-tour','Fictional tour'],['media_assets','path','legacy/grant-fixture.webp','Fictional image']]){
     const counted=await client.query('select count(*) from (select * from public.'+table+') c');
     assert.ok(Number(counted.rows[0].count)>0);
     assert.equal((await client.query('select title from public.'+table+' where '+lookup+'=$1',[key])).rows[0].title,expected);
   }
   assert.equal((await client.query("select key from public.site_settings where key='grant_fixture_setting'")).rowCount,1);
   await assert.rejects(()=>client.query('select value from public.site_settings'),{code:'42501'});
 });
 await test('027 leaves customer and moderation tables private and does not permit CMS overwrites',async()=>{
   await client.query('reset role');
   const roleName='service_role';
   for(const [table,extra] of [['content_entries','id'],['media_assets','id'],['site_settings','updated_at']]){
     const {rows:[priv]}=await client.query("select has_table_privilege($1,$2,'UPDATE,DELETE') as write, has_any_column_privilege($1,$2,'UPDATE') as column_update, has_column_privilege($1,$2,$3,'INSERT') as extra, has_table_privilege($1,$2,'INSERT') as broad_insert",[roleName,'public.'+table,extra]);
     assert.deepEqual(priv,{write:false,column_update:false,extra:false,broad_insert:false});
   }
   for(const table of ['public.profiles','public.ride_requests','public.quotations','public.contact_enquiries','public.audit_logs','private.customer_feedback']){
     const {rows:[priv]}=await client.query("select has_any_column_privilege($1,$2,'SELECT,INSERT,UPDATE') as exposed",[roleName,table]);
     assert.equal(priv.exposed,false);
   }
   for(const role of ['anon','authenticated'])for(const table of ['content_entries','media_assets','site_settings']){
     const {rows:[priv]}=await client.query("select has_any_column_privilege($1,$2,'INSERT,UPDATE') as write, has_table_privilege($1,$2,'DELETE') as remove",[role,'public.'+table]);
     assert.deepEqual(priv,{write:false,remove:false});
   }
   await as(null,'aal1','anon');
   assert.equal((await client.query("select slug from public.content_entries where slug='grant-fixture-tour'")).rowCount,1);
   assert.equal((await client.query("select key from public.site_settings where key='grant_fixture_setting'")).rowCount,0);
   await as(a);assert.equal((await client.query("select key from public.site_settings where key='grant_fixture_setting'")).rowCount,0);
 });
 await test('027 replay is idempotent without enabling default grants',async()=>{
   await client.query('reset role');
   await client.query(grantRepairSql);
   await as(null,'aal1','service_role');
   assert.equal((await client.query("select slug from public.content_entries where slug='grant-fixture-tour'")).rowCount,1);
   await assert.rejects(()=>client.query('select value from public.site_settings'),{code:'42501'});
   await client.query('reset role');
   await client.query('create table public.grant_027_default_probe(id uuid)');
   try{
     for(const role of ['anon','authenticated','service_role']){
       const {rows:[priv]}=await client.query("select has_any_column_privilege($1,'public.grant_027_default_probe','SELECT,INSERT,UPDATE') as exposed",[role]);
       assert.equal(priv.exposed,false);
     }
   }finally{await client.query('drop table public.grant_027_default_probe');}
 });

 await test('stored Shared Taxi and Private Transfer each keep separate immutable intake emails',async()=>{
   await client.query('reset role');
   const sharedId=ids[0];
   const pair=async id=>(await client.query('select template,recipient,payload from public.notification_outbox where dedupe_key in ($1,$2) order by template',['operations:'+id,'request:'+id])).rows;
   const shared=await pair(sharedId);
   assert.equal(shared.length,2);
   assert.equal(shared[0].template,'intake_operations_email');
   assert.equal(shared[0].recipient,'@operations');
   assert.equal(shared[0].payload.kind,'shared_taxi');
   assert.match(shared[0].payload.details.pickup_address,/PRIVATE HOTEL/);
   assert.equal(shared[1].template,'intake_traveller_email');
   assert.deepEqual(Object.keys(shared[1].payload).sort(),['kind','reference']);
   const payload={kind:'private',pickup_town:'Colombo',pickup_address:'Fictional station',destination_town:'Galle',dropoff_address:'Fictional lodge',travel_date:date,pickup_time:'13:15',flexible:false,adults:3,children:1,small_luggage:4,large_luggage:1,child_seats:1,accessibility:'Fictional accessibility request',notes:'Fictional luggage note',shared_consent:false,terms:true,terms_version:'2026-12-v1'};
   await as(b);const idem=randomUUID();
   const stored=await rpc('create_ride_request',[payload,idem]);
   assert.equal((await rpc('create_ride_request',[payload,idem])).id,stored.id);
   await as(owner,'aal2');
   assert.equal((await client.query('select id from public.ride_requests where id=$1',[stored.id])).rowCount,1);
   const rows=await pair(stored.id);
   assert.equal(rows.length,2);
   assert.equal(rows[0].payload.details.pickup_address,payload.pickup_address);
   assert.equal(rows[0].payload.details.notes,payload.notes);
   assert.deepEqual(rows[1].payload,{kind:'private_transfer',reference:stored.reference});
   await as(b);await denied(()=>rpc('create_ride_request',[{...payload,terms:false},randomUUID()]));
   await client.query('reset role');
   assert.equal((await client.query("select count(*) from public.ride_requests where pickup_address='Fictional station'")).rows[0].count,'1');
 });
 await test('stored Contact keeps both notices once and failed intake stores queue no email',async()=>{
   const input={idempotency_key:randomUUID(),name:'Fictional Contact',email:'contact@example.test',phone:'+94770000019',subject:'Fictional question',category:'general',message:'Private test enquiry message'};
   await as(null,'aal1','service_role');
   const ref=await rpc('submit_enquiry',[input]);
   assert.equal(await rpc('submit_enquiry',[input]),ref);
   await denied(()=>rpc('submit_enquiry',[{...input,message:'different retry'}]));
   await denied(()=>rpc('submit_enquiry',[{...input,idempotency_key:randomUUID(),email:null}]));
   await as(owner,'aal2');
   const {rows:[record]}=await client.query('select id from public.contact_enquiries where reference=$1',[ref]);
   const {rows}=await client.query('select template,recipient,payload from public.notification_outbox where dedupe_key in ($1,$2) order by template',['enquiry-ops:'+record.id,'enquiry:'+record.id]);
   assert.equal(rows.length,2);
   assert.equal(rows[0].recipient,'@operations');
   assert.equal(rows[0].payload.details.message,input.message);
   assert.deepEqual(rows[1],{template:'intake_traveller_email',recipient:input.email,payload:{kind:'contact',reference:ref}});
   const count=await client.query('select count(*) from public.contact_enquiries where subject=$1',[input.subject]);
   assert.equal(count.rows[0].count,'1');
 });
 await test('intake claims only fresh tagged email, keeps sibling acceptance, and never replays aged ambiguity',async()=>{
   await client.query('reset role');
   await client.query("update public.notification_outbox set created_at=now()-interval '2 hours' where template in ('intake_operations_email','intake_traveller_email')");
   const freshRef=randomUUID(), retryRef=randomUUID(), oldRef=randomUUID(), legacyRef=randomUUID(), agedRef=randomUUID();
   await client.query("insert into public.notification_outbox(id,dedupe_key,recipient,template,payload,created_at,first_intake_email_attempt_at) values ($1::uuid,$1::uuid::text,'@operations','intake_operations_email','{}',now(),null),($2::uuid,$2::uuid::text,'guest@example.test','intake_traveller_email','{}',now(),null),($3::uuid,$3::uuid::text,'@operations','intake_operations_email','{}',now()-interval '1 hour',null),($4::uuid,$4::uuid::text,'@operations','operations','{}',now(),null),($5::uuid,$5::uuid::text,'@operations','intake_operations_email','{}',now(),now()-interval '24 hours')",[freshRef,retryRef,oldRef,legacyRef,agedRef]);
   const cutoff=(await client.query("select now()-interval '10 seconds' as cutoff")).rows[0].cutoff.toISOString();
   await as(null,'aal1','service_role');
   const oldWorker=(await client.query("select id from public.claim_notification_channels(array['email'],20)")).rows.map(x=>x.id);
   assert.ok(![freshRef,retryRef,oldRef,agedRef].some(id=>oldWorker.includes(id)));
   const batch=(await client.query('select id,lease_token,first_intake_email_attempt_at from public.claim_intake_email_notifications($1,4)',[cutoff])).rows;
   assert.deepEqual(batch.map(j=>j.id).sort(),[freshRef,retryRef].sort());
   const sent=batch.find(j=>j.id===freshRef), retry=batch.find(j=>j.id===retryRef);
   await rpc('record_delivery',[sent.id,sent.lease_token,'fake-provider-accepted','accepted']);
   await rpc('finalize_delivery',[sent.id,sent.lease_token,true,'accepted']);
   await rpc('finalize_delivery',[retry.id,retry.lease_token,false,'retry_email_429']);
   await client.query('reset role');
   await client.query('update public.notification_outbox set available_at=now() where id=$1',[retryRef]);
   const status=(await client.query('select state,delivery_status from public.notification_outbox where id=$1',[agedRef])).rows[0];
   assert.deepEqual(status,{state:'failed',delivery_status:'needs_review'});
   await as(null,'aal1','service_role');
   const next=(await client.query('select id,first_intake_email_attempt_at from public.claim_intake_email_notifications($1,4)',[cutoff])).rows;
   assert.deepEqual(next,[{id:retryRef,first_intake_email_attempt_at:retry.first_intake_email_attempt_at}]);
 });

 // Exact Contact fixture acceptance against real scratch database roles, with no transport.
 const smokeMailbox='smoke-traveller@example.test';
 const smokeInput={name:'MahiMaps Delivery Test',email:smokeMailbox,phone:'',subject:'[TEST] MahiMaps inbox smoke',
   category:'general',message:'Synthetic delivery test only. No action is needed.'};
 const smokeClaim=(connection,ref,email=smokeMailbox)=>connection.query('select * from public.claim_intake_email_smoke($1,$2)',[ref,email]);
 async function newContact(input=smokeInput){
   await as(null,'aal1','service_role');
   return rpc('submit_enquiry',[{...input,idempotency_key:randomUUID()}]);
 }
 const smokeRef=await newContact(), otherSmokeRef=await newContact(), staleSmokeRef=await newContact();
 const brokenSmokeRef=await newContact(), ordinaryRef=await newContact({...smokeInput,message:'A separate ordinary enquiry.'});
 await test('030 grants exact-pair claim only to service_role, without outbox table access',async()=>{
   const permission={code:'42501'};
   await as(null,'aal1','anon');await assert.rejects(()=>smokeClaim(client,smokeRef),permission);
   await as(owner,'aal2');await assert.rejects(()=>smokeClaim(client,smokeRef),permission);
   await as(null,'aal1','service_role');await assert.rejects(()=>client.query('select id from public.notification_outbox'),permission);
 });
 await test('030 labels only the exact fixture and rejects wrong, expired and incomplete pairs without touching them',async()=>{
   await client.query('reset role');
   await client.query("update public.contact_enquiries set created_at=now()-interval '61 minutes' where reference=$1",[staleSmokeRef]);
   await client.query("update public.notification_outbox set recipient='alternate@example.test' where payload->>'reference'=$1 and template='intake_traveller_email'",[brokenSmokeRef]);
   const tags=(await client.query("select payload->>'reference' ref,payload->'smoke_test' tag from public.notification_outbox where payload->>'reference'=any($1)",[[smokeRef,otherSmokeRef,ordinaryRef]])).rows;
   assert.equal(tags.filter(r=>r.ref===smokeRef && r.tag===true).length,2);
   assert.equal(tags.filter(r=>r.ref===otherSmokeRef && r.tag===true).length,2);
   assert.equal(tags.filter(r=>r.ref===ordinaryRef && r.tag===null).length,2);
   await as(null,'aal1','service_role');
   assert.equal((await smokeClaim(client,smokeRef,'alternate@example.test')).rowCount,0);
   for(const ref of [ordinaryRef,staleSmokeRef,brokenSmokeRef,null]) assert.equal((await smokeClaim(client,ref)).rowCount,0);
   await client.query('reset role');
   assert.equal((await client.query("select count(*) from public.notification_outbox where payload->>'reference'=any($1) and (attempts<>0 or lease_token is not null)",[[smokeRef,otherSmokeRef,staleSmokeRef,brokenSmokeRef,ordinaryRef]])).rows[0].count,'0');
 });
 await test('030 leases only the exact pair, serializes concurrent manual calls, and does not replay a failed half',async()=>{
   await client.query('reset role');
   const snapshot=()=>client.query("select * from public.notification_outbox where (payload->>'reference') is distinct from $1 order by id",[smokeRef]);
   const before=(await snapshot()).rows, second=pg.getPgClient();
   await second.connect();
   try{
     await as(null,'aal1','service_role');await second.query('set role service_role');
     const [one,two]=await Promise.all([smokeClaim(client,smokeRef),smokeClaim(second,smokeRef)]);
     assert.deepEqual([one.rowCount,two.rowCount].sort(),[0,2]);
     const pair=[...one.rows,...two.rows];
     assert.deepEqual(pair.map(j=>j.payload.reference),[smokeRef,smokeRef]);
     assert.deepEqual(pair.map(j=>j.recipient).sort(),['@operations',smokeMailbox]);
     const op=pair.find(j=>j.recipient==='@operations'), traveller=pair.find(j=>j.recipient===smokeMailbox);
     await rpc('record_delivery',[op.id,op.lease_token,'fake-smoke-provider','accepted']);
     await rpc('finalize_delivery',[op.id,op.lease_token,true,'accepted']);
     await rpc('finalize_delivery',[traveller.id,traveller.lease_token,false,'retry_email_429']);
     await client.query('reset role');
     await client.query('update public.notification_outbox set available_at=now(),attempts=0 where id=$1',[traveller.id]);
     await as(null,'aal1','service_role');assert.equal((await smokeClaim(client,smokeRef)).rowCount,0);
     await client.query('reset role');assert.deepEqual((await snapshot()).rows,before);
   }finally{await second.end();}
 });
 await test('030 permanently excludes tagged jobs from legacy and normal intake claims',async()=>{
   await as(null,'aal1','service_role');
   const legacy=(await client.query("select payload from public.claim_notification_channels(array['email'],20)")).rows;
   assert.ok(legacy.every(r=>r.payload.smoke_test!==true));
   const normal=(await client.query("select payload from public.claim_intake_email_notifications(now()-interval '10 seconds',4)")).rows;
   assert.ok(normal.some(r=>r.payload.reference===ordinaryRef));
   assert.ok(normal.every(r=>r.payload.smoke_test!==true));
 });

 console.log(`\n${passed} PostgreSQL assertions passed. Supabase Auth/Storage/Realtime delivery still require staging integration tests.`);
}catch(e){console.error(e);process.exitCode=1}finally{if(client)await client.end().catch(()=>{});await pg.stop().catch(()=>{});console.log('Test cluster stopped. Scratch directory: '+directory)}
