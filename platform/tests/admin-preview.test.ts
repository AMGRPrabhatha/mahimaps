import {describe,it,expect} from 'vitest';
import {assertPreviewRuntime,isLocalRequest} from '../dev/admin-preview/guard.mjs';
import {createPreviewStore} from '../dev/admin-preview/store.mjs';
import {modules} from '../packages/core/src/modules';
describe('local preview environment boundaries',()=>{
 it('requires explicit development startup',()=>{expect(()=>assertPreviewRuntime({},[])).toThrow();expect(()=>assertPreviewRuntime({},['--local-preview'])).not.toThrow();expect(()=>assertPreviewRuntime({NODE_ENV:'development'},['--local-preview'])).not.toThrow()});
 for(const mode of ['production','test','staging','preview'])it('refuses '+mode+' runtime',()=>expect(()=>assertPreviewRuntime({NODE_ENV:mode},['--local-preview'])).toThrow());
 for(const key of ['VERCEL','VERCEL_ENV','NETLIFY','CONTEXT','RENDER','FLY_APP_NAME','CF_PAGES','AWS_EXECUTION_ENV','AWS_LAMBDA_FUNCTION_NAME','WEBSITE_INSTANCE_ID','RAILWAY_ENVIRONMENT','RAILWAY_ENVIRONMENT_NAME','HEROKU_APP_NAME','K_SERVICE','CI'])it('refuses hosted '+key,()=>expect(()=>assertPreviewRuntime({NODE_ENV:'development',[key]:'preview'},['--local-preview'])).toThrow());
 it('rejects production build/deploy lifecycle and labels',()=>{for(const npm_lifecycle_event of ['build','deploy','start'])expect(()=>assertPreviewRuntime({npm_lifecycle_event},['--local-preview'])).toThrow();for(const APP_ENV of ['production','staging','preview'])expect(()=>assertPreviewRuntime({APP_ENV},['--local-preview'])).toThrow()});
 it('enforces loopback, Host, Origin and no proxy headers',()=>{const valid={socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:3003',origin:'http://127.0.0.1:3003'}};expect(isLocalRequest(valid)).toBe(true);expect(isLocalRequest({...valid,socket:{remoteAddress:'192.168.1.1'}})).toBe(false);for(const headers of [{...valid.headers,host:'evil.example:3003'},{...valid.headers,origin:'https://evil.example'},{...valid.headers,'x-forwarded-for':'127.0.0.1'},{...valid.headers,'sec-fetch-site':'cross-site'}])expect(isLocalRequest({...valid,headers})).toBe(false)});
});
describe('isolated sample data workflows',()=>{
 it('mutates only its own instance and resets all sample changes',()=>{const a=createPreviewStore(modules),b=createPreviewStore(modules);const id=a.manage({action:'save',module:'drivers',data:{full_name:'A local sample',phone:'+12025550199'}}).result;expect(a.rows('drivers').some(r=>r.id===id)).toBe(true);expect(b.rows('drivers').some(r=>r.id===id)).toBe(false);a.reset();expect(a.rows('drivers').some(r=>r.id===id)).toBe(false)});
 it('rejects unsupported mutations without pretending success',()=>expect(()=>createPreviewStore(modules).manage({action:'send_live_sms',data:{}})).toThrow('not implemented'));
 it('keeps invalid trip creation and overpayments out of sample data',()=>{const s=createPreviewStore(modules);expect(()=>s.manage({action:'save_trip',data:{trip:{kind:'shared'},request_ids:[],stops:[]}})).toThrow();expect(()=>s.manage({action:'save',module:'payments',data:{booking_id:s.rows('bookings')[0].id,amount_minor:99999999,currency:'LKR',kind:'payment',method:'cash',reference:'OVER'}})).toThrow('balance')});
 it('simulates quotation acceptance independently and never calls a provider',()=>{const s=createPreviewStore(modules),request=s.rows('ride-requests')[1];const q=s.manage({action:'save',module:'quotations',data:{request_id:request.id,price_minor:500000,currency:'LKR',valid_until:'2030-12-31T18:00',included:'Sample',terms:'Sample'}}).result;expect(s.find('quotations',q).delivery).toContain('no email or SMS');s.manage({action:'preview_accept_quote',id:q});expect(s.find('quotations',q).status).toBe('accepted');expect(s.rows('bookings').find(b=>b.request_id===request.id)?.price_minor).toBe(500000)});
 it('requires all sample customers to accept before trip confirmation',()=>{const s=createPreviewStore(modules),trip=s.rows('private-trips')[0];expect(()=>s.manage({action:'confirm_trip',id:trip.id})).toThrow('Every independent booking')});
});
describe('preview data controls',()=>{
 it('date filters change dashboard figures without changing current resource totals',()=>{const s=createPreviewStore(modules);const initial=s.snapshot(),filtered=s.snapshot('2000-01-01','2000-12-31');expect(initial.dashboard.metrics.pending_requests).toBeGreaterThan(0);expect(filtered.dashboard.metrics.pending_requests).toBe(0);expect(filtered.dashboard.finances[0].expected_revenue_minor).toBe(0);expect(filtered.dashboard.metrics.verified_drivers).toBe(initial.dashboard.metrics.verified_drivers)});
});

describe('preview records match the Admin forms',()=>{
 it('returns saved route stops in pickup/drop-off order for re-editing',()=>{
  const store=createPreviewStore(modules),request=store.rows('ride-requests').find(r=>r.reference==='DEMO-REQ-001');
  const start=request.travel_date+'T02:30:00.000Z',end=request.travel_date+'T04:00:00.000Z';
  const data={trip:{kind:'shared',departure_at:start,arrival_at:end},request_ids:[request.id],stops:[
   {request_id:request.id,kind:'pickup',position:0,arrival_at:start},
   {request_id:request.id,kind:'dropoff',position:1,arrival_at:end},
  ]};
  const {result:id}=store.manage({action:'save_trip',data});
  const stops=store.snapshot().stops.filter(s=>s.trip_id===id);
  expect(stops.map(s=>s.kind)).toEqual(['pickup','dropoff']);
  expect(store.manage({action:'save_trip',id,data:{...data,stops}}).result).toBe(id);
 });
 it('keeps bookings and ordered stops consistent when a planning trip is edited',()=>{
  const store=createPreviewStore(modules);
  const pickup=store.rows('ride-requests').find(r=>r.reference==='DEMO-REQ-001'),other=store.rows('ride-requests').find(r=>r.reference==='DEMO-REQ-002');
  const date=pickup.travel_date,at=(time:string)=>date+'T'+time+':00.000Z';
  const trip={kind:'shared',departure_at:at('02:30'),arrival_at:at('04:30')};
  const stops=[ {request_id:pickup.id,kind:'pickup',position:0,arrival_at:at('02:30')}, {request_id:other.id,kind:'pickup',position:1,arrival_at:at('03:00')}, {request_id:pickup.id,kind:'dropoff',position:2,arrival_at:at('04:00')}, {request_id:other.id,kind:'dropoff',position:3,arrival_at:at('04:30')} ];
  const id=store.manage({action:'save_trip',data:{trip,request_ids:[pickup.id,other.id],stops}}).result;
  const reduceToOne={trip,request_ids:[pickup.id],stops:stops.filter(s=>s.request_id===pickup.id).map((s,position)=>({...s,position}))};
  expect(()=>store.manage({action:'save_trip',id,data:reduceToOne})).toThrow('Cancel removed bookings explicitly');
  expect(store.snapshot().stops.filter(s=>s.trip_id===id)).toHaveLength(4);
  const booking=store.rows('bookings').find(b=>b.trip_id===id&&b.request_id===other.id);
  store.manage({action:'cancel_booking',id:booking.id,data:{reason:'Fictional cancellation'}});
  expect(store.find('ride_requests',other.id).status).toBe('cancelled');
  expect(store.manage({action:'save_trip',id,data:reduceToOne}).result).toBe(id);
  expect(store.snapshot().stops.filter(s=>s.trip_id===id).map(s=>s.kind)).toEqual(['pickup','dropoff']);
  expect(store.find('trip_bookings',booking.id).status).toBe('cancelled');
 });
 it('publishes the linked request and preserves the previous quote when revised',()=>{
  const store=createPreviewStore(modules),request=store.rows('ride-requests').find(r=>r.reference==='DEMO-REQ-001');
  const data={request_id:request.id,price_minor:10000,currency:'LKR',valid_until:'2030-10-01T07:00',included:'Sample',terms:'Sample'};
  const first=store.manage({action:'save',module:'quotations',data:{...data,save_as_draft:true}}).result;
  store.manage({action:'publish_quote',id:first});
  expect(store.find('ride_requests',request.id).status).toBe('quotation_sent');
  const next=store.manage({action:'save',module:'quotations',id:first,data:{...data,price_minor:12000}}).result;
  expect(next).not.toBe(first);
  expect(store.find('quotations',first)).toMatchObject({status:'superseded',price_minor:10000,version:1});
  expect(store.find('quotations',next)).toMatchObject({status:'sent',price_minor:12000,version:2});
 });
 it('persists the sharing image selected in the Admin editor',()=>{
  const store=createPreviewStore(modules),tour=store.rows('tour-packages')[0],image='/assets/images/ella-nine-arch.webp';
  store.manage({action:'save',module:'tour-packages',id:tour.id,data:{slug:tour.slug,title:tour.title,summary:tour.summary,status:'published',seo_title:'Sample SEO',social_image_picker:image}});
  expect(store.find('content_entries',tour.id).metadata).toMatchObject({title:'Sample SEO',og_image:image});
 });
 it('stores explicit shared-travel consent on a fictional Admin request',()=>{
  const store=createPreviewStore(modules),date=store.snapshot().date;
  const {result}=store.manage({action:'save_request',data:{kind:'shared',adults:'1',pickup_town:'Sample Galle',destination_town:'Sample Ella',travel_date:date,pickup_time:'08:00',shared_consent:'on'}});
  expect(store.find('ride_requests',result)).toMatchObject({kind:'shared',shared_consent:true,passenger_count:1});
 });
});
