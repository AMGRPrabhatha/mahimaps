import {randomUUID} from 'node:crypto';
import {previewCmsRows} from './cms-fixtures.mjs';
const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
export function createPreviewStore(modules){
 const tables={},files=new Map();let notes=[],documents=[],redirects=[];
 const date=new Date(Date.now()+86400000).toISOString().slice(0,10),now=()=>new Date().toISOString();
 const table=name=>tables[name]??=[];
 const add=(name,row)=>{const saved={id:randomUUID(),created_at:now(),updated_at:now(),...row};table(name).unshift(saved);return saved};
 const error=message=>{throw new Error(message)};
 function reset(){
  for(const key of Object.keys(tables))delete tables[key];files.clear();notes=[];documents=[];redirects=[];
  ['Anika Sample','Daniel Sample','Maya Sample','Oliver Sample'].forEach((full_name,i)=>add('profiles',{id:uuid(10+i),full_name,email:`traveller${i+1}@example.invalid`,phone:`+1202555010${i}`,role:'customer'}));
  ['Preview Driver One','Preview Driver Two'].forEach((full_name,i)=>add('drivers',{id:uuid(20+i),full_name,phone:`+1202555012${i}`,whatsapp:'',base_location:i?'Ella':'Galle',regions:['Southern','Central'],licence_number:`SAMPLE-${i+1}`,licence_expiry:'2030-12-31',verified:true,active:true,internal_notes:'Fictional local preview record'}));
  ['Sample touring van','Sample sedan'].forEach((make_model,i)=>add('vehicles',{id:uuid(30+i),driver_id:uuid(20+i),make_model,category:i?'car':'van',registration:`DEMO-${i+1}`,passenger_capacity:i?3:7,small_luggage_capacity:7,large_luggage_capacity:4,child_seats:1,air_conditioning:true,insurance_expiry:'2030-12-31',verified:true,active:true}));
  ['Unawatuna','Mirissa','Matara','Airport'].forEach((pickup_town,i)=>add('ride_requests',{id:uuid(40+i),reference:`DEMO-REQ-00${i+1}`,customer_id:uuid(10+i),kind:i===3?'private':'shared',pickup_town,destination_town:i===3?'Galle':'Udawalawe',pickup_address:'Sample hotel reception',dropoff_address:'Sample destination',travel_date:date,pickup_time:['08:00','08:30','09:00','10:00'][i],flexible:false,earliest_time:null,latest_time:null,adults:1,children:0,passenger_count:1,small_luggage:1,large_luggage:0,child_seats:0,status:'submitted',shared_consent:true,terms:true}));
  add('ride_requests',{id:uuid(44),reference:'DEMO-REQ-005',customer_id:uuid(10),kind:'shared',pickup_town:'Galle',destination_town:'Ella',travel_date:date,pickup_time:'08:00',flexible:false,earliest_time:null,latest_time:null,adults:1,children:0,passenger_count:1,small_luggage:1,large_luggage:0,child_seats:0,status:'confirmed'});
  add('trip_stops',{id:uuid(240),trip_id:uuid(50),request_id:uuid(44),position:0,kind:'pickup',town:'Galle',address:'Sample pickup',arrival_at:date+'T02:30:00Z'});
  add('trip_stops',{id:uuid(241),trip_id:uuid(50),request_id:uuid(44),position:1,kind:'dropoff',town:'Ella',address:'Sample drop-off',arrival_at:date+'T06:30:00Z'});
  add('trips',{id:uuid(50),reference:'DEMO-TRIP-001',kind:'shared',status:'confirmed',driver_id:uuid(20),vehicle_id:uuid(30),departure_at:date+'T02:30:00Z',arrival_at:date+'T06:30:00Z',internal_notes:'Fictional confirmed example',needs_review:false});
  add('trips',{id:uuid(51),reference:'DEMO-PRIVATE-001',kind:'private',status:'planning',driver_id:uuid(21),vehicle_id:uuid(31),departure_at:date+'T04:30:00Z',arrival_at:date+'T07:30:00Z'});
  add('quotations',{id:uuid(60),reference:'DEMO-QUOTE-001',request_id:uuid(44),price_minor:800000,currency:'LKR',status:'accepted',included:'Sample driver and vehicle',terms:'Preview-only terms',valid_until:'2030-12-31T18:00:00Z',notes:'No message was sent.'});
  add('trip_bookings',{id:uuid(70),reference:'DEMO-BOOK-001',request_id:uuid(44),customer_id:uuid(10),trip_id:uuid(50),quotation_id:uuid(60),status:'confirmed',price_minor:800000,currency:'LKR'});
  add('payments',{id:uuid(80),booking_id:uuid(70),reference:'DEMO-CASH-001',kind:'payment',method:'cash',amount_minor:300000,currency:'LKR'});
  add('driver_payouts',{id:uuid(81),trip_id:uuid(50),reference:'DEMO-PAYOUT-001',amount_minor:100000,currency:'LKR'});
  add('trip_finances',{id:uuid(90),trip_id:uuid(50),currency:'LKR',driver_cost_minor:350000,other_cost_minor:50000,commission_method:'manual',commission_value:0});
  for(const [name,rows] of Object.entries(previewCmsRows()))for(const row of rows)add(name,row);
  add('contact_enquiries',{id:uuid(140),reference:'DEMO-ENQ-001',name:'Preview Traveller',email:'traveller@example.invalid',subject:'A sample journey',message:'Can you arrange a fictional coastal trip?',status:'new'});
  add('admin_profiles',{id:uuid(150),full_name:'Local Preview Administrator',email:'preview@example.invalid',role:'owner',active:true});
  add('notifications',{id:uuid(160),title:'Sample ride request received',href:'/ride-requests?record='+uuid(40),read:false});
  add('notification_outbox',{id:uuid(161),recipient:'sample@example.invalid',template:'sample-quotation',state:'failed',last_error:'Simulated failure; no external delivery attempted',attempts:0});
  add('audit_logs',{id:uuid(170),action:'preview_initialized',table_name:'local_memory',details:'Only fictional, temporary preview data is loaded.'});
 }
 function rows(module){const mod=modules[module];if(!mod)return[];let records=table(mod.table||module);if(mod.kind)records=records.filter(r=>r.kind===mod.kind);if(['shared-trips','private-trips'].includes(module))records=records.filter(r=>r.kind===(module==='shared-trips'?'shared':'private'));return structuredClone(records.map(r=>{const request=table('ride_requests').find(x=>x.id===r.request_id),booking=table('trip_bookings').find(x=>x.id===r.booking_id),trip=table('trips').find(x=>x.id===r.trip_id),customer=table('profiles').find(x=>x.id===(r.customer_id||request?.customer_id||booking?.customer_id)),driver=table('drivers').find(x=>x.id===r.driver_id),vehicle=table('vehicles').find(x=>module==='drivers'?x.driver_id===r.id:x.id===r.vehicle_id);return {...r,customer_name:customer?.full_name,request_reference:request?.reference,booking_reference:booking?.reference,trip_reference:trip?.reference,trip_kind:trip?.kind,driver_name:driver?.full_name,vehicle_name:vehicle?.registration}}))}
 function find(name,id){return table(name).find(r=>r.id===id)||error('The selected preview record was not found.')}
 function upsert(name,id,data){if(id){Object.assign(find(name,id),data,{updated_at:now()});return id}return add(name,data).id}
 function audit(action,module,id){add('audit_logs',{action,table_name:module||'local_preview',record_id:id,details:'Simulated locally. No external service was contacted.'})}
 function dashboard(from='',to=''){
  const within=value=>(!from||String(value).slice(0,10)>=from)&&(!to||String(value).slice(0,10)<=to);
  const requestDate=id=>find('ride_requests',id).travel_date;
  const requests=rows('ride-requests').filter(r=>within(r.travel_date)),trips=table('trips'),bookings=table('trip_bookings').filter(b=>within(requestDate(b.request_id)));
  const accepted=table('quotations').filter(r=>r.status==='accepted'&&within(requestDate(r.request_id))).reduce((n,r)=>n+Number(r.price_minor),0);
  const paid=table('payments').filter(r=>bookings.some(b=>b.id===r.booking_id)).reduce((n,r)=>n+(r.kind==='refund'?-1:1)*r.amount_minor,0);
  const cost=table('trip_finances').filter(r=>within(find('trips',r.trip_id).departure_at)).reduce((n,r)=>n+r.driver_cost_minor+r.other_cost_minor,0);
  return {metrics:{new_requests:table('ride_requests').filter(r=>r.status==='submitted'&&within(r.created_at)).length,awaiting_quotations:table('quotations').filter(r=>r.status==='sent'&&r.valid_until>now()&&within(requestDate(r.request_id))).length,upcoming_trips:trips.filter(t=>t.status==='confirmed'&&t.departure_at>now()&&within(t.departure_at)).length,active_shared_trips:trips.filter(t=>t.kind==='shared'&&t.status==='in_progress').length,received_requests:table('ride_requests').filter(r=>within(r.created_at)).length,pending_requests:requests.filter(r=>['submitted','under_review','finding_driver'].includes(r.status)).length,active_trips:trips.filter(r=>!['cancelled','completed'].includes(r.status)).length,confirmed_bookings:bookings.filter(r=>r.status==='confirmed').length,customers:table('profiles').filter(r=>within(r.created_at)).length,verified_drivers:table('drivers').filter(r=>r.verified).length},finances:[{currency:'LKR',expected_revenue_minor:accepted,collected_minor:paid,outstanding_minor:Math.max(0,accepted-paid),agreed_costs_minor:cost,estimated_margin_minor:accepted-cost}]};
 }
 function snapshot(from,to){return {modules:Object.keys(modules),records:Object.fromEntries(Object.keys(modules).map(key=>[key,rows(key)])),dashboard:dashboard(from,to),stops:structuredClone([...table('trip_stops')].sort((a,b)=>a.position-b.position)),finances:structuredClone(table('trip_finances')),notes:structuredClone(notes),documents:structuredClone(documents),redirects:structuredClone(redirects),date,preview:true}}
 function sendQuote(quote){const request=find('ride_requests',quote.request_id);quote.status='sent';quote.delivery='simulated: no email or SMS';request.status='quotation_sent'}
 function manage(p){const {action,module,id}=p,data=p.data||{};let result=id;
  if(action==='save'){
   const mod=modules[module];if(!mod?.fields)error('This module has no editable preview form.');
   for(const f of mod.fields){if(f.required&&(data[f.name]==null||data[f.name]===''))error(f.label+' is required.');if(f.type==='number'&&data[f.name]!=null&&(!Number.isSafeInteger(data[f.name])||data[f.name]<0))error('Invalid '+f.label)}
   if(['payments','driver-payouts'].includes(module)){
    if(!Number.isSafeInteger(data.amount_minor)||data.amount_minor<=0)error('Enter a positive amount.');if(data.currency!=='LKR')error('This sample ledger uses LKR.');
    if(module==='payments'){const booking=find('trip_bookings',data.booking_id);const net=table('payments').filter(r=>r.booking_id===booking.id).reduce((n,r)=>n+(r.kind==='refund'?-1:1)*r.amount_minor,0);if(data.kind==='refund'&&data.amount_minor>net)error('Refund exceeds preview collections.');if(data.kind!=='refund'&&net+data.amount_minor>booking.price_minor)error('Payment exceeds the sample booking balance.')}else find('trips',data.trip_id);
   }
   const saved={...data};if(mod.kind){saved.kind=mod.kind;saved.metadata={...(data.details||{}),title:data.seo_title||'',description:data.seo_description||'',...(data.social_image_picker?{og_image:data.social_image_picker}:{})};delete saved.details;delete saved.social_image_picker}
   if(module==='quotations'){
    find('ride_requests',data.request_id);if(data.price_minor<=0)error('Enter a positive quotation price.');
    const history=table('quotations').filter(q=>q.request_id===data.request_id);
    if(history.some(q=>q.status==='accepted'))error('Request a quotation revision before replacing an accepted quotation.');
    for(const prior of history)if(['draft','sent'].includes(prior.status))prior.status='superseded';
    saved.status=data.save_as_draft?'draft':'sent';delete saved.save_as_draft;
    saved.version=Math.max(0,...history.map(q=>q.version||0),history.length)+1;
    saved.reference='DEMO-QUOTE-'+String(table('quotations').length+1).padStart(3,'0');saved.delivery='simulated: no email or SMS';
    result=upsert(mod.table,undefined,saved);
    if(saved.status==='sent')sendQuote(find('quotations',result));
   }else result=upsert(mod.table,id,saved);
  }else if(action==='save_request'){
   const count=Number(data.adults),consent=data.shared_consent==='on'||data.shared_consent===true;
   if(data.kind==='shared'&&!consent)error('Confirm shared-travel consent for this fictional request.');
   if(!['shared','private'].includes(data.kind))error('Choose a sample journey type.');
   if(!data.pickup_town||!data.destination_town||!/^\d{4}-\d{2}-\d{2}$/.test(data.travel_date)||!Number.isInteger(count)||count<1||count>20)error('Enter a route, travel date and 1–20 adults.');
   result=add('ride_requests',{...data,reference:'DEMO-REQ-'+String(table('ride_requests').length+1).padStart(3,'0'),status:'submitted',adults:count,children:0,passenger_count:count,small_luggage:1,large_luggage:0,child_seats:0,flexible:false,earliest_time:null,latest_time:null,shared_consent:data.kind==='shared'&&consent,terms:true,customer_id:uuid(10)}).id;
  }else if(action==='save_trip'){
   const {trip,request_ids:ids,stops}=data;if(!trip||!Array.isArray(ids)||!ids.length||!Array.isArray(stops))error('Choose journey requests and stops.');if(new Set(ids).size!==ids.length)error('Duplicate request.');if(trip.kind==='private'&&ids.length!==1)error('A private trip needs one request.');
   if(id){
    const existing=find('trips',id),active=table('trip_bookings').filter(b=>b.trip_id===id&&b.status!=='cancelled'),assigned=new Set(active.map(b=>b.request_id));
    if(!['draft','planning','driver_assigned','awaiting_customer_confirmations','ready_to_confirm'].includes(existing.status))error('Reopen the confirmed trip before editing its arrangements.');
    if(active.some(b=>['accepted','confirmed','picked_up','dropped_off','completed'].includes(b.status)))error('Request a quotation revision before changing accepted arrangements.');
    if(table('quotations').some(q=>assigned.has(q.request_id)&&q.status==='sent'))error('Withdraw quotations before editing this trip.');
    if(active.some(b=>!ids.includes(b.request_id)))error('Cancel removed bookings explicitly before saving the trip.');
   }
   if(!Number.isFinite(Date.parse(trip.departure_at))||!Number.isFinite(Date.parse(trip.arrival_at))||trip.arrival_at<=trip.departure_at)error('Arrival must follow departure.');
   for(const rid of ids){find('ride_requests',rid);const own=stops.filter(s=>s.request_id===rid);if(own.length!==2||own[0].kind!=='pickup'||own[1].kind!=='dropoff')error('Each pickup must precede its drop-off.');}
   if(stops.some((s,i)=>!ids.includes(s.request_id)||!Number.isFinite(Date.parse(s.arrival_at))||s.arrival_at<trip.departure_at||s.arrival_at>trip.arrival_at||(i>0&&s.arrival_at<stops[i-1].arrival_at)))error('Stop times must be within the journey and in route order.');
   const vehicle=trip.vehicle_id?find('vehicles',trip.vehicle_id):null;if(trip.driver_id)find('drivers',trip.driver_id);let load=0;for(const stop of stops){load+=(stop.kind==='pickup'?1:-1)*find('ride_requests',stop.request_id).passenger_count;if(vehicle&&load>vehicle.passenger_capacity)error('Vehicle passenger capacity exceeded.');}
   result=upsert('trips',id,{...trip,status:'planning',reference:id?find('trips',id).reference:'DEMO-TRIP-'+String(table('trips').length+1).padStart(3,'0')});
   tables.trip_stops=table('trip_stops').filter(s=>s.trip_id!==result);for(const stop of stops)add('trip_stops',{...stop,trip_id:result,town:find('ride_requests',stop.request_id)[stop.kind==='pickup'?'pickup_town':'destination_town']});
   for(const rid of ids){let booking=table('trip_bookings').find(b=>b.request_id===rid&&b.trip_id===result&&b.status!=='cancelled');if(!booking)booking=add('trip_bookings',{reference:'DEMO-BOOK-'+(table('trip_bookings').length+1),request_id:rid,trip_id:result,status:'awaiting_acceptance',currency:'LKR',price_minor:0,customer_id:find('ride_requests',rid).customer_id});find('ride_requests',rid).status='trip_proposed'}
  }else if(action==='preview_accept_quote'){
   const quote=find('quotations',id);if(quote.status!=='sent')error('Only a sent sample quotation can be accepted.');quote.status='accepted';let booking=table('trip_bookings').find(b=>b.request_id===quote.request_id&&b.status!=='cancelled');if(!booking)booking=add('trip_bookings',{reference:'DEMO-BOOK-'+(table('trip_bookings').length+1),request_id:quote.request_id,customer_id:find('ride_requests',quote.request_id).customer_id});Object.assign(booking,{quotation_id:quote.id,price_minor:quote.price_minor,currency:quote.currency,status:'accepted'});find('ride_requests',quote.request_id).status='quotation_accepted';
  }else if(action==='confirm_trip'){
   const trip=find('trips',id),bookings=table('trip_bookings').filter(b=>b.trip_id===id&&b.status!=='cancelled');if(!trip.driver_id||!trip.vehicle_id)error('Assign a driver and vehicle first.');if(!bookings.length||bookings.some(b=>b.status!=='accepted'))error('Every independent booking must accept its sample quotation first.');trip.status='confirmed';for(const b of bookings)b.status='confirmed';
  }else if(['progress_trip','reopen_trip','cancel_trip'].includes(action)){
   const trip=find('trips',id);const allowed={confirmed:'in_progress',in_progress:'completed'};if(action==='progress_trip'&&allowed[trip.status]!==data.status)error('Invalid preview trip transition.');trip.status=action==='progress_trip'?data.status:action==='cancel_trip'?'cancelled':'planning';if(action==='cancel_trip')for(const b of table('trip_bookings').filter(b=>b.trip_id===id))b.status='cancelled';
  }else if(action==='request_status')find('ride_requests',id).status=data.status;
  else if(action==='note')notes.push({id:randomUUID(),request_id:id,note:data.note,created_at:now()});
  else if(action==='publish_quote'){const q=find('quotations',id);if(q.status!=='draft')error('Only a draft quotation can be published.');sendQuote(q)}
  else if(['withdraw_quote','revise_quote'].includes(action)){
   const q=find('quotations',id);
   if(action==='withdraw_quote'&&!['draft','sent'].includes(q.status))error('Only an unaccepted quotation can be withdrawn.');
   if(action==='revise_quote'){
    if(q.status!=='accepted')error('Only an accepted quotation can be revised.');
    const b=table('trip_bookings').find(row=>row.quotation_id===q.id&&row.status==='accepted');
    if(b?.trip_id&&['confirmed','in_progress','completed','cancelled'].includes(find('trips',b.trip_id).status))error('Reopen the confirmed trip before revising its quotation.');
    if(b){b.status='awaiting_acceptance';b.accepted_snapshot=null}
    find('ride_requests',q.request_id).status='trip_proposed';
   }
   q.status='superseded';
  }
  else if(action==='cancel_booking'){const b=find('trip_bookings',id);b.status='cancelled';b.cancellation_requested_at=now();b.cancellation_reason=data.reason;find('ride_requests',b.request_id).status='cancelled';if(b.trip_id)find('trips',b.trip_id).needs_review=true}
  else if(action==='progress_booking')find('trip_bookings',id).status=data.status;
  else if(action==='setting'){const existing=table('site_settings').find(r=>r.key===data.key);result=upsert('site_settings',existing?.id,{key:data.key,value:data.sections?{sections:data.sections}:data.value})}
  else if(action==='finances'){find('trips',id);const row=table('trip_finances').find(r=>r.trip_id===id);result=upsert('trip_finances',row?.id,{...data,trip_id:id})}
  else if(action==='document')documents.push({...data,id:randomUUID(),resource_id:id});
  else if(action==='redirect'){if(!data.source?.startsWith('/')||!data.destination?.startsWith('/')||data.source===data.destination||data.source.startsWith('//')||data.destination.startsWith('//'))error('Use distinct local paths.');redirects.push({...data,id:randomUUID()})}
  else if(action==='invite_admin'){result=add('admin_profiles',{email:data.email,role:data.role,active:true,invitation:'simulated locally; no invitation sent'}).id}
  else if(action==='admin_role')Object.assign(find('admin_profiles',id),data);
  else if(action==='retry_notification'){find('notification_outbox',id).state='simulated';find('notification_outbox',id).last_error='No external delivery attempted'}
  else if(['archive_media','replace_media'].includes(action)){
   const old=find('media_assets',id);const refs=table('content_entries').filter(r=>r.image_url===old.url);if(action==='archive_media'&&refs.length)error('This sample image is referenced by preview content.');if(action==='replace_media'){const replacement=find('media_assets',data.replacement);for(const r of refs)r.image_url=replacement.url;for(const s of table('site_settings'))for(const k of Object.keys(s.value||{}))if(s.value[k]===old.url)s.value[k]=replacement.url}old.archived_at=now();old.published=false;
  }else error('This action is not implemented in the isolated preview. No change was made.');
  audit(action,module,id);return {ok:true,result,preview:true,message:'Simulated locally. No external service was contacted.'};
 }
 function options(kind,q='',selected=''){
  const contentKind=new Map([['tours','tour'],['destinations','destination'],['services','service']]).get(kind);
  const mapping=new Map([['drivers','drivers'],['requests','ride_requests'],['bookings','trip_bookings'],['trips','trips'],['media','media_assets']]);
  const source=contentKind?'content_entries':mapping.get(kind);
  if(!source)return [];
  return table(source).filter(r=>!r.archived_at&&(!contentKind||(r.kind===contentKind&&r.status!=='archived')))
   .map(r=>({id:r.id,label:r.full_name||r.title||[r.reference,r.pickup_town,r.destination_town].filter(Boolean).join(' · '),url:r.url,alt:r.alt,slug:r.slug}))
   .filter(o=>o.id===selected||o.label?.toLowerCase().includes(q.toLowerCase()));
 }
 function upload(data,bytes,mime){if(files.size>=50)error('Reset preview data before adding more files.');const id=randomUUID(),path='local-preview/'+id;files.set(path,{bytes,mime});if(data.bucket==='website-media')add('media_assets',{id,title:data.title||'Preview upload',alt:data.alt||'',category:data.category||'travel',published:false,archived_at:null,url:'/preview-file/'+id,sort_order:0});audit('upload','local_memory',id);return {id,path,url:'/preview-file/'+id,preview:true}}
 function exportState(){return {tables,notes,documents,redirects,files:[...files].map(([key,file])=>[key,{mime:file.mime,bytes:file.bytes.toString('base64')}])}}
 function restoreState(state){for(const key of Object.keys(tables))delete tables[key];Object.assign(tables,state.tables);notes=state.notes||[];documents=state.documents||[];redirects=state.redirects||[];files.clear();for(const[key,file]of state.files||[])files.set(key,{mime:file.mime,bytes:Buffer.from(file.bytes,'base64')})}
 reset();return {tables,files,reset,rows,snapshot,manage,options,upload,find,exportState,restoreState};
}
