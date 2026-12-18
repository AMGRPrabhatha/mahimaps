import {afterEach,describe,it,expect} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createPreviewStore} from '../dev/admin-preview/store.mjs';
import {createLocalService} from '../dev/local-testing/service.mjs';
import {modules} from '../packages/core/src/modules';
import * as validation from '../packages/core/src/validation';
const directories:string[]=[];
function fixture(directory=mkdtempSync(path.join(tmpdir(),'mahimaps-shared-local-'))){directories.push(directory);const store=createPreviewStore(modules);return {directory,store,service:createLocalService({store,validation,secret:'a'.repeat(64),storageDir:directory})}}
afterEach(()=>{for(const dir of new Set(directories.splice(0)))rmSync(dir,{recursive:true,force:true})});
describe('shared isolated local service',()=>{
 it('persists the same authoritative records across process-store reconstruction',()=>{const a=fixture();a.store.tables.content_entries[0].title='Persisted local FAQ';a.service.persist();const b=fixture(a.directory);expect(b.store.tables.content_entries[0].title).toBe('Persisted local FAQ')});
 it('denies anonymous private data and forbidden arbitrary tables',()=>{const{service}=fixture();for(const table of ['profiles','ride_requests','quotations','trip_bookings','drivers','audit_logs','notification_outbox'])expect(()=>service.query({table,filters:[]},'')).toThrow();expect(()=>service.query({operation:'rpc',name:'customer_bookings'},'')).toThrow()});
 it('exposes only published original content and public settings',()=>{const{store,service}=fixture();store.tables.content_entries[0].status='draft';const data=service.query({table:'content_entries',filters:[]},'').data;expect(data).toHaveLength(6);expect(data.every((r:{status:string})=>r.status==='published')).toBe(true);store.tables.site_settings.push({key:'integration_secret',value:{secret:'fictional'}});expect(service.query({table:'site_settings',filters:[]},'').data.some((r:{key:string})=>r.key==='integration_secret')).toBe(false)});
 it('never publishes private or unpublished uploaded file bytes',()=>{const{store,service}=fixture();const file=store.upload({bucket:'driver-documents'},Buffer.from('private'), 'application/pdf');expect(service.publicFile(file.url)).toBeNull();const media=store.upload({bucket:'website-media',title:'Local image'},Buffer.from('image'),'image/webp');expect(service.publicFile(media.url)).toBeNull();store.tables.media_assets.find((r:{id:string})=>r.id===media.id).published=true;expect(service.publicFile(media.url).bytes.toString()).toBe('image');store.tables.media_assets.find((r:{id:string})=>r.id===media.id).archived_at=new Date().toISOString();expect(service.publicFile(media.url)).toBeNull()});
 it('preserves ledger idempotency and refuses locked-trip edits',()=>{const{store,service}=fixture();const booking=store.tables.trip_bookings[0];const operation={action:'save',module:'payments',idempotency_key:'11111111-1111-4111-8111-111111111111',data:{booking_id:booking.id,amount_minor:10000,currency:'LKR',kind:'payment',method:'cash',reference:'IDEMPOTENT-LOCAL'}};const first=service.manage(operation);expect(service.manage(operation)).toEqual(first);expect(store.tables.payments.filter((p:{reference:string})=>p.reference==='IDEMPOTENT-LOCAL')).toHaveLength(1);expect(()=>service.manage({...operation,data:{...operation.data,amount_minor:20000}})).toThrow(/different data/);const trip=store.tables.trips.find((t:{status:string})=>t.status==='confirmed');expect(()=>service.manage({action:'save_trip',id:trip.id,data:{}})).toThrow(/Reopen/)});
 it('keeps collections, driver obligations, commission targets and realized margins separate',()=>{const{store,service}=fixture();const trip=store.tables.trips.find((t:{kind:string})=>t.kind==='shared');service.manage({action:'finances',id:trip.id,data:{currency:'LKR',driver_cost_minor:350000,other_cost_minor:50000,commission_method:'percentage',commission_value:10.5}});let row=store.snapshot().finances.find((r:{id:string})=>r.id===trip.id);expect(row.expected_revenue_minor).toBe('800000');expect(row.collected_minor).toBe('300000');expect(row.outstanding_minor).toBe('500000');expect(row.driver_obligation_minor).toBe('250000');expect(row.target_commission_minor).toBe('42000');expect(row.estimated_margin_minor).toBe('400000');expect(row.realized_margin_minor).toBeNull();trip.status='completed';row=store.snapshot().finances.find((r:{id:string})=>r.id===trip.id);expect(row.realized_margin_minor).toBe('-100000')});
 it('enforces approved windows, verified resources and segment passenger/luggage capacity',()=>{const{store,service}=fixture();const requests=store.rows('ride-requests').filter((r:{kind:string;status:string})=>r.kind==='shared'&&r.status==='submitted').sort((a:{pickup_time:string},b:{pickup_time:string})=>a.pickup_time.localeCompare(b.pickup_time));const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);for(const r of requests)store.find('ride_requests',r.id).travel_date=date;const driver=store.tables.drivers[0],vehicle=store.tables.vehicles.find((v:{passenger_capacity:number})=>v.passenger_capacity===7);const data={trip:{kind:'shared',driver_id:driver.id,vehicle_id:vehicle.id,departure_at:date+'T08:00:00+05:30',arrival_at:date+'T12:00:00+05:30'},request_ids:requests.map((r:{id:string})=>r.id),stops:[...requests.map((r:{id:string;pickup_time:string})=>({request_id:r.id,kind:'pickup',arrival_at:date+'T'+r.pickup_time+':00+05:30'})),...requests.map((r:{id:string})=>({request_id:r.id,kind:'dropoff',arrival_at:date+'T12:00:00+05:30'}))].map((s,i)=>({...s,position:i}))};driver.verified=false;expect(()=>service.manage({action:'save_trip',data})).toThrow(/verified/);driver.verified=true;vehicle.passenger_capacity=2;expect(()=>service.manage({action:'save_trip',data})).toThrow(/capacity/);vehicle.passenger_capacity=7;vehicle.small_luggage_capacity=2;expect(()=>service.manage({action:'save_trip',data})).toThrow(/capacity/);vehicle.small_luggage_capacity=7;data.stops[0].arrival_at=date+'T07:00:00+05:30';expect(()=>service.manage({action:'save_trip',data})).toThrow(/window/)});

 it('offers actual tours and services in admin content pickers',()=>{
  const {store}=fixture();
  expect(store.options('tours','coastal').map(o=>o.slug)).toEqual(['sample-tour']);
  expect(store.options('services','transfer').map(o=>o.slug)).toEqual(['sample-service']);
  expect(store.options('destinations','galle').map(o=>o.slug)).toEqual(['sample-destination']);
  const selected=store.options('tours')[0];
  expect(store.options('tours','not another title',selected.id)).toEqual([selected]);
 });
 it('copies the trip builder pickup time into the customer quotation',()=>{
  const {store,service}=fixture();
  const request=store.tables.ride_requests.find(r=>r.kind==='shared'&&r.status==='submitted');
  const date=new Date(Date.now()+4*86400000).toISOString().slice(0,10);
  Object.assign(request,{travel_date:date,pickup_time:'08:00',flexible:true,earliest_time:'07:30',latest_time:'09:30'});
  const pickup=date+'T03:00:00.000Z',dropoff=date+'T07:00:00.000Z';
  const driver=store.tables.drivers[0],vehicle=store.tables.vehicles.find(v=>v.driver_id===driver.id);
  service.manage({action:'save_trip',data:{trip:{kind:'shared',driver_id:driver.id,vehicle_id:vehicle.id,departure_at:pickup,arrival_at:dropoff},request_ids:[request.id],stops:[
   {request_id:request.id,kind:'pickup',position:0,arrival_at:pickup},
   {request_id:request.id,kind:'dropoff',position:1,arrival_at:dropoff},
  ]}});
  const result=service.manage({action:'save',module:'quotations',data:{request_id:request.id,price_minor:150000,currency:'LKR',valid_until:date+'T07:00',included:'Simulated transfer',terms:'Fictional quote only'}});
  expect(request.pickup_time).toBe('08:00');
  expect(store.find('quotations',result.result).pickup_at).toBe(pickup);
 });
});
