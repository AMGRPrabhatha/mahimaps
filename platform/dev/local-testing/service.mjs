// Local-only shared customer/admin data service. Not imported by either production app.
import {randomBytes,randomInt,randomUUID,timingSafeEqual,createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import path from 'node:path';
export function createLocalService({store,validation,secret,storageDir}){
 const sessions=new Map(),challenges=new Map(),cookie='mahimaps_local_customer';
 const table=name=>store.tables[name]??=[];
 const now=()=>new Date().toISOString();
 const fail=(message,status=400)=>{const e=new Error(message);e.status=status;throw e};
 const add=(name,data)=>{const row={id:randomUUID(),created_at:now(),updated_at:now(),...data};table(name).unshift(row);return row};
 const stateFile=path.join(storageDir,'state.json');mkdirSync(storageDir,{recursive:true,mode:0o700});
 function persist(){const data=JSON.stringify({version:1,...store.exportState()});writeFileSync(stateFile+'.tmp',data,{mode:0o600});renameSync(stateFile+'.tmp',stateFile)}
 function seed(){for(const [i,name]of ['A','B','C'].entries())if(!table('profiles').some(p=>p.email===`customer-${name.toLowerCase()}@example.test`))add('profiles',{full_name:`Test Customer ${name}`,email:`customer-${name.toLowerCase()}@example.test`,phone:`+1202555020${i}`,whatsapp:'',country:'Test',notification_method:'email'});}
 if(existsSync(stateFile)){const data=JSON.parse(readFileSync(stateFile,'utf8'));if(data.version!==1)throw new Error('Unsupported local test data version');store.restoreState(data)}seed();persist();
 function reset(){store.reset();sessions.clear();challenges.clear();seed();for(const quote of table('quotations')){quoteSnapshot(quote);quote.delivered_at=quote.created_at;}persist()}
 function session(cookies,required=true){const token=(cookies||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1);const value=sessions.get(token);if(!value||value.expires<Date.now()){if(required)fail('Please sign in to your local test account.',401);return null}return {token,profile:store.find('profiles',value.id)}}
 function delivery(profile,title,details={}){add('notification_outbox',{recipient:profile.email||profile.phone,template:title,state:'simulated',attempts:0,last_error:'LOCAL TEST ONLY — no email, SMS or provider request sent',details});}
 function notice(profile,title,href){add('notifications',{recipient_id:profile?.id||null,audience:profile?'customer':'operations',title,href,read:false});if(profile)delivery(profile,title)}
 const adminNotice=(title,href)=>notice(null,title,href);
 function own(profile,tableName,id){const row=store.find(tableName,id);const customerId=row.customer_id||(row.request_id&&store.find('ride_requests',row.request_id).customer_id);if(customerId!==profile.id)fail('This record is not available to your account.',403);return row}
 function history(row,type,oldStatus){add('booking_status_history',{customer_id:row.customer_id||store.find('ride_requests',row.request_id).customer_id,entity_type:type,entity_id:row.id,old_status:oldStatus,new_status:row.status})}
 function ownFeedback(profile){return table('customer_feedback').find(row=>row.customer_id===profile.id);}
 function feedbackProjection(row){return row?{public_name:row.public_name,comment:row.comment,rating:row.rating,status:row.status,revision:row.revision,submitted_at:row.submitted_at,updated_at:row.updated_at,published_at:row.published_at??null}:null;}
 function feedbackSnapshot(profile){return {ready:validation.profileCanLeaveFeedback(profile),deletion_pending:!!profile.deletion_requested_at,feedback:feedbackProjection(ownFeedback(profile))};}
 function feedbackPage(rows,value,size,project){const page=validation.feedbackPageNumber(value);return {rows:rows.slice((page-1)*size,page*size).map(project),count:rows.length};}
 function publicFeedback(page){
  const rows=table('customer_feedback').filter(r=>r.status==='approved'&&r.published_at&&r.consented_at&&table('profiles').some(p=>p.id===r.customer_id&&!p.deletion_requested_at)).sort((a,b)=>b.published_at.localeCompare(a.published_at)||a.id.localeCompare(b.id));
  return feedbackPage(rows,page,validation.publicFeedbackPageSize,r=>({id:r.id,public_name:r.public_name,comment:r.comment,rating:r.rating}));
 }
 function adminFeedback(status,page){
  const statusFilter=validation.feedbackFilterSchema.safeParse(status??'pending');
  const rows=table('customer_feedback').filter(r=>statusFilter.data==='all'||r.status===(statusFilter.data||'pending')).sort((a,b)=>b.submitted_at.localeCompare(a.submitted_at)||a.id.localeCompare(b.id));
  return feedbackPage(rows,page,validation.adminFeedbackPageSize,r=>({id:r.id,...feedbackProjection(r)}));
 }
 function submitFeedback(profile,input){
  if(!validation.profileCanLeaveFeedback(profile))fail('Complete your profile before leaving feedback.',403);
  const {public_name,comment,rating}=validation.customerFeedbackSchema.parse(input);
  const prior=ownFeedback(profile);if(prior&&['pending','approved'].includes(prior.status))fail('You already have feedback in review or published.',409);
  const at=now(),fields={public_name,comment,rating,status:'pending',revision:prior?prior.revision+1:1,consented_at:at,submitted_at:at,updated_at:at,published_at:null};
  if(prior)Object.assign(prior,fields);else add('customer_feedback',{customer_id:profile.id,...fields});
 }
 function withdrawFeedback(profile,revision){
  const row=ownFeedback(profile);
  if(!row||!['pending','approved'].includes(row.status)||row.revision!==revision)return false;
  Object.assign(row,{status:'withdrawn',updated_at:now(),published_at:null});
  return true;
 }
 function moderateFeedback(id,input){
  const {decision,revision}=validation.feedbackModerationSchema.parse(input);
  const row=table('customer_feedback').find(it=>it.id===id);
  const rules={approve:['pending','approved'],reject:['pending','rejected'],unpublish:['approved','unpublished']};
  const [from,to]=rules[decision];
  if(!row||row.status!==from||row.revision!==revision)fail('This feedback has changed. Refresh the moderation queue and try again.',409);
  if(decision==='approve'&&(!row.consented_at||!table('profiles').some(p=>p.id===row.customer_id&&!p.deletion_requested_at)))fail('This feedback cannot be published.',409);
  const at=now();Object.assign(row,{status:to,updated_at:at,published_at:decision==='approve'?at:null});
  add('audit_logs',{action:'feedback_'+decision,table_name:'customer_feedback',record_id:row.id});
  persist();return {ok:true,result:null,preview:true};
 }
 function query(input,cookies){
  if(!input||typeof input!=='object')fail('Invalid local query');
  const current=session(cookies,false)?.profile;
  if(input.operation==='user')return {data:{user:current?{id:current.id,email:current.email,phone:current.phone}:null},error:null};
  if(input.operation==='rpc')return {data:customerRpc(input.name,current,input.args||{}),error:null};
  const allowed=['profiles','ride_requests','quotations','trip_bookings','content_entries','site_settings','media_assets'];if(!allowed.includes(input.table))fail('This data source is unavailable.',403);
  let rows=table(input.table).map(r=>({...r}));
  if(input.table==='content_entries')rows=rows.filter(r=>r.status==='published');
  else if(input.table==='media_assets')rows=rows.filter(r=>r.published&&!r.archived_at);
  else if(input.table==='site_settings')rows=rows.filter(r=>['homepage','homepage_sections','contact','social','footer','seo','driver_community'].includes(r.key)).map(r=>({...r,public:true}));
  else {if(!current)fail('Please sign in.',401);if(input.table==='profiles')rows=rows.filter(r=>r.id===current.id);else rows=rows.filter(r=>(r.customer_id||(r.request_id&&store.find('ride_requests',r.request_id).customer_id))===current.id);if(input.table==='quotations')rows=rows.filter(r=>r.status!=='draft'&&(r.delivered_at||['accepted','rejected'].includes(r.status)));}
  for(const f of input.filters||[]){if(!/^[a-z_]+$/.test(f.key))fail('Invalid filter');if(f.op==='eq')rows=rows.filter(r=>r[f.key]===f.value);else if(f.op==='in')rows=rows.filter(r=>Array.isArray(f.value)&&f.value.includes(r[f.key]));else fail('Unsupported local filter');}
  if(input.order)rows.sort((a,b)=>String(a[input.order.key]||'').localeCompare(String(b[input.order.key]||''))*(input.order.ascending?1:-1));
  if(input.limit)rows=rows.slice(0,Math.min(1000,input.limit));
  if(!['content_entries','site_settings','media_assets'].includes(input.table)){
   const fields={profiles:['id','full_name','email','phone','whatsapp','country','notification_method','deletion_requested_at'],ride_requests:['id','customer_id','reference','kind','status','pickup_town','pickup_address','destination_town','dropoff_address','travel_date','pickup_time','adults','children','small_luggage','large_luggage','notes','created_at'],quotations:['id','customer_id','request_id','reference','status','price_minor','currency','pickup_at','valid_until','snapshot','version','created_at'],trip_bookings:['id','customer_id','reference','status','created_at']};
   rows=rows.map(r=>Object.fromEntries(fields[input.table].filter(k=>r[k]!==undefined).map(k=>[k,r[k]])));
  }
  return {data:input.single?rows[0]||null:rows,error:null};
 }
 function customerRpc(name,profile,args){
  if(name==='published_customer_feedback')return publicFeedback(args.page_number);
  if(!profile)fail('Please sign in.',401);
  if(name==='customer_feedback_snapshot')return feedbackSnapshot(profile);
  const bookings=table('trip_bookings').filter(b=>b.customer_id===profile.id);
  if(name==='claim_registration_event')return false;
  if(name==='customer_history')return table('booking_status_history').filter(h=>h.customer_id===profile.id&&(!args.request_uuid||h.entity_id===args.request_uuid));
  if(name==='customer_payment_summary')return bookings.map(b=>{const paid=table('payments').filter(p=>p.booking_id===b.id).reduce((n,p)=>n+(p.kind==='refund'?-1:1)*Number(p.amount_minor),0);return {booking_id:b.id,outstanding_minor:String(Math.max(0,b.price_minor-paid)),status:paid>=b.price_minor&&b.price_minor>0?'paid':paid>0?'partially_paid':'unpaid'}});
  if(name==='customer_bookings')return bookings.map(b=>{const quote=table('quotations').find(q=>q.id===b.quotation_id),trip=table('trips').find(t=>t.id===b.trip_id),request=store.find('ride_requests',b.request_id),driver=trip&&table('drivers').find(d=>d.id===trip.driver_id),vehicle=trip&&table('vehicles').find(v=>v.id===trip.vehicle_id);return {id:b.id,reference:b.reference,status:b.status,trip_status:trip?.status||'planning',journey:quote?{...quote.snapshot,price_minor:b.price_minor,currency:b.currency,pickup_at:quote.pickup_at}:null,driver:driver&&['confirmed','in_progress','completed'].includes(trip.status)?{name:driver.full_name,phone:driver.phone,vehicle:vehicle?.make_model||'',registration:vehicle?.registration||''}:null,payments:table('payments').filter(p=>p.booking_id===b.id).map(p=>({kind:p.kind,amount_minor:p.amount_minor,currency:p.currency,reference:p.reference,method:p.method})),cancellation_requested_at:b.cancellation_requested_at||null,cancellation_reason:b.cancellation_reason||null,pickup:request.pickup_town}});
  fail('Unsupported local customer operation.',403);
 }
 function validateTrip(trip,ids,stops,id){
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||!Array.isArray(stops)||stops.length!==ids.length*2)fail('Each request must have one pickup and one drop-off.');
  if(!['shared','private'].includes(trip.kind))fail('Choose a shared or private trip.');const requests=ids.map(rid=>store.find('ride_requests',rid));if(requests.some(r=>['cancelled','completed','rejected','expired'].includes(r.status)))fail('Inactive requests cannot join a trip.');
  if(trip.kind==='private'&&requests.some(r=>r.kind==='shared'))fail('Private trips require private transfer requests.');
  if(trip.kind==='shared'&&requests.some(r=>r.kind!=='shared'||!r.shared_consent))fail('Shared trips require each customer’s shared-travel consent.');
  for(const request of requests){if(table('trip_bookings').some(b=>b.request_id===request.id&&b.trip_id!==id&&b.status!=='cancelled'))fail('Request already belongs to another active booking.');const ownStops=stops.filter(s=>s.request_id===request.id);if(ownStops.length!==2||ownStops[0].kind!=='pickup'||ownStops[1].kind!=='dropoff')fail('Pickup must precede drop-off.');const pickup=ownStops[0].arrival_at;const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo'}).format(new Date(pickup));const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(pickup));if(date!==request.travel_date||(request.flexible?(time<request.earliest_time||time>request.latest_time):time!==request.pickup_time))fail('Pickup must match the customer’s approved date and time window.');}
  const driver=trip.driver_id?store.find('drivers',trip.driver_id):null,vehicle=trip.vehicle_id?store.find('vehicles',trip.vehicle_id):null;
  const date=String(trip.departure_at).slice(0,10);
  if(driver&&(!driver.active||!driver.verified||!driver.licence_expiry||driver.licence_expiry<date))fail('Choose an active verified driver with a valid licence.');
  if(vehicle&&(!vehicle.active||!vehicle.verified||!vehicle.insurance_expiry||vehicle.insurance_expiry<date))fail('Choose an active verified insured vehicle.');
  for(const other of table('trips'))if(other.id!==id&&!['completed','cancelled'].includes(other.status)&&new Date(other.departure_at)<new Date(trip.arrival_at)&&new Date(other.arrival_at)>new Date(trip.departure_at)&&((trip.driver_id&&other.driver_id===trip.driver_id)||(trip.vehicle_id&&other.vehicle_id===trip.vehicle_id)))fail('Driver or vehicle already assigned during this time.');
  const load={passenger_count:0,small_luggage:0,large_luggage:0,child_seats:0},capacity={passenger_count:'passenger_capacity',small_luggage:'small_luggage_capacity',large_luggage:'large_luggage_capacity',child_seats:'child_seats'};
  for(const stop of stops){const r=requests.find(r=>r.id===stop.request_id);if(!r)fail('Unknown stop request');for(const key of Object.keys(load)){load[key]+=(stop.kind==='pickup'?1:-1)*Number(r[key]||0);if(vehicle&&load[key]>Number(vehicle[capacity[key]]||0))fail('Vehicle capacity exceeded: '+key.replaceAll('_',' '));}}
 }
 function quoteSnapshot(quote){const r=store.find('ride_requests',quote.request_id);const booking=table('trip_bookings').find(b=>b.request_id===r.id&&b.trip_id&&b.status!=='cancelled');
  const pickup=booking&&table('trip_stops').find(s=>s.trip_id===booking.trip_id&&s.request_id===r.id&&s.kind==='pickup');
  quote.customer_id=r.customer_id;quote.pickup_at=pickup?.arrival_at||`${r.travel_date}T${r.pickup_time}:00+05:30`;quote.version??=table('quotations').filter(q=>q.request_id===r.id).length;quote.snapshot={pickup_town:r.pickup_town,pickup_address:r.pickup_address,destination_town:r.destination_town,dropoff_address:r.dropoff_address,passengers:r.passenger_count,included:quote.included,terms:quote.terms,price_minor:quote.price_minor,currency:quote.currency};}
 function manage(p){
  const {action,module,id}=p,data=p.data||{};
  if(action==='moderate_feedback')return moderateFeedback(id,data);
  const fingerprint=p.idempotency_key?createHash('sha256').update(JSON.stringify({action,module,id,data})).digest('hex'):null;
  if(p.idempotency_key){if(!/^[0-9a-f-]{36}$/i.test(p.idempotency_key))fail('Invalid local operation key.');const prior=table('local_idempotency').find(r=>r.key===p.idempotency_key);if(prior){if(prior.fingerprint!==fingerprint)fail('This operation key was already used with different data.',409);return prior.result;}}
  if(action==='save_trip'&&id&&['confirmed','in_progress','completed','cancelled'].includes(store.find('trips',id).status))fail('Reopen a confirmed trip before editing its arrangements.');
  if(action==='reopen_trip'&&store.find('trips',id).status!=='confirmed')fail('Only a confirmed trip can be reopened for approval.');
  if(action==='cancel_trip'&&['completed','cancelled'].includes(store.find('trips',id).status))fail('A completed or cancelled trip cannot be cancelled again.');
  if(action==='save_trip')validateTrip(data.trip,data.request_ids,data.stops,id);
  if(action==='confirm_trip'){const trip=store.find('trips',id);if(!['planning','driver_assigned','awaiting_customer_confirmations','ready_to_confirm'].includes(trip.status))fail('Only a planning trip can be confirmed.');const bookings=table('trip_bookings').filter(b=>b.trip_id===id&&b.status!=='cancelled');validateTrip(trip,bookings.map(b=>b.request_id),table('trip_stops').filter(s=>s.trip_id===id).sort((a,b)=>a.position-b.position),id);if(bookings.some(b=>!table('quotations').some(q=>q.id===b.quotation_id&&q.status==='accepted')))fail('Every customer must accept their current quotation.');}
  if(action==='save'&&module==='quotations'){const r=store.find('ride_requests',data.request_id);if(!Number.isSafeInteger(data.price_minor)||data.price_minor<=0||data.currency!=='LKR'||!data.valid_until||new Date(data.valid_until)<=new Date())fail('Use a positive LKR price and a future quotation expiry.');if(table('trip_bookings').some(b=>b.request_id===r.id&&b.trip_id&&['confirmed','in_progress','completed'].includes(store.find('trips',b.trip_id).status)))fail('Reopen the confirmed trip before changing its quotation.');}
  if(action==='progress_booking'){const row=store.find('trip_bookings',id);if(({confirmed:'picked_up',picked_up:'dropped_off'})[row.status]!==data.status)fail('Invalid booking status transition.');if(store.find('trips',row.trip_id).status!=='in_progress')fail('Start the trip before updating pickup or drop-off.');}
  if(action==='progress_trip'&&data.status==='completed'&&table('trip_bookings').some(b=>b.trip_id===id&&!['cancelled','dropped_off','completed'].includes(b.status)))fail('Mark each passenger dropped off before completing the trip.');
  if(action==='finances'){for(const key of ['driver_cost_minor','other_cost_minor'])if(!Number.isSafeInteger(Number(data[key]))||Number(data[key])<0)fail('Enter valid non-negative costs.');if(!['manual','fixed','percentage'].includes(data.commission_method)||!Number.isFinite(Number(data.commission_value))||Number(data.commission_value)<0||!/^\d+(?:\.\d{1,4})?$/.test(String(data.commission_value))||(data.commission_method==='fixed'&&!Number.isSafeInteger(Number(data.commission_value))))fail('Enter a valid commission method and non-negative value.');}
  if(action==='save'&&module==='driver-payouts'){const costs=table('trip_finances').find(f=>f.trip_id===data.trip_id&&f.currency===data.currency);const paid=table('driver_payouts').filter(p=>p.trip_id===data.trip_id&&p.currency===data.currency).reduce((n,p)=>n+Number(p.amount_minor),0);if(!costs||paid+Number(data.amount_minor)>Number(costs.driver_cost_minor))fail('Payout exceeds the agreed remaining driver obligation.');}
  const affected=table('trip_bookings').filter(b=>b.trip_id===id&&b.status!=='cancelled').map(b=>b.id);
  const oldStatus=id&&['progress_booking','cancel_booking'].includes(action)?store.find('trip_bookings',id).status:null;
  const result=store.manage(p);
  if(action==='save'&&module==='quotations'){const quote=store.find('quotations',result.result);quoteSnapshot(quote);if(quote.status==='sent')quote.delivered_at=now();if(quote.status==='sent'){const r=store.find('ride_requests',quote.request_id);notice(store.find('profiles',r.customer_id),'Your personal quotation '+quote.reference,'/account/quotations');}}
  if(action==='publish_quote'){const quote=store.find('quotations',id);quoteSnapshot(quote);quote.delivered_at=now();notice(store.find('profiles',quote.customer_id),'Your personal quotation '+quote.reference,'/account/quotations');}
  if(['confirm_trip','progress_trip','cancel_trip','reopen_trip'].includes(action)){const trip=store.find('trips',id);for(const b of table('trip_bookings').filter(b=>affected.includes(b.id))){const old=b.status;if(trip.status==='completed')b.status='completed';if(action==='reopen_trip'){b.status='awaiting_acceptance';for(const q of table('quotations'))if(q.id===b.quotation_id)q.status='superseded';}const r=store.find('ride_requests',b.request_id);r.status=trip.status==='in_progress'?r.status:trip.status==='planning'?'trip_proposed':trip.status;history(b,'trip_bookings',old);notice(store.find('profiles',b.customer_id),'Journey '+trip.reference+': '+trip.status.replaceAll('_',' '),'/account/bookings');}}
  if(['progress_booking','cancel_booking'].includes(action)){const b=store.find('trip_bookings',id);if(action==='cancel_booking')store.find('ride_requests',b.request_id).status='cancelled';history(b,'trip_bookings',oldStatus);notice(store.find('profiles',b.customer_id),'Booking '+b.reference+': '+b.status.replaceAll('_',' '),'/account/bookings');}
  if(action==='save'&&module==='payments'){const p=store.find('payments',result.result),b=store.find('trip_bookings',p.booking_id);notice(store.find('profiles',b.customer_id),'Payment recorded for '+b.reference,'/account/bookings');}
  if(p.idempotency_key)add('local_idempotency',{key:p.idempotency_key,fingerprint,result});persist();return result;
 }
 async function handle(req,res){
  const url=new URL(req.url,'http://'+req.headers.host),route=url.pathname;const mutation=!['GET','HEAD'].includes(req.method);
  const send=(status,value)=>{if(mutation&&status<300)persist();res.statusCode=status;res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(value));};
  try{
   let input={};if(mutation){const parts=[];let size=0;for await(const part of req){size+=part.length;if(size>524288)fail('Request too large',413);parts.push(part)}input=JSON.parse(Buffer.concat(parts).toString()||'{}');}
   if(route==='/__local/query'){if(req.method!=='POST'||req.headers['x-mahimaps-local-secret']!==secret)fail('Internal local bridge only.',403);return send(200,query(input,req.headers.cookie));}
   if(route==='/api/local-auth/challenge'&&req.method==='POST'){
    const email=String(input.contact||'').trim().toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))fail('Enter a valid test email.');if(challenges.size>=100)fail('Too many local challenges. Reset local test data.');let profile=table('profiles').find(p=>p.email===email);
    if(input.mode==='register'){if(profile)fail('That local account exists. Choose Sign in.');profile=add('profiles',{full_name:'',email,phone:null,whatsapp:'',country:'',notification_method:'email'});}else if(!profile)fail('No local account found. Choose Register.');
    const id=randomBytes(24).toString('hex'),code=String(randomInt(100000,1000000));challenges.set(id,{id:profile.id,code,expires:Date.now()+300000,attempts:0});delivery(profile,'Simulated sign-in OTP',{code,expires_at:new Date(Date.now()+300000).toISOString()});return send(200,{challenge_id:id,development_code:code,message:'Local simulated OTP only. No email or SMS was sent.'});
   }
   if(route==='/api/local-auth/verify'&&req.method==='POST'){
    const challenge=challenges.get(input.challenge_id);if(!challenge||challenge.expires<Date.now()||challenge.attempts++>=5)fail('This local code expired. Request another code.');const candidate=Buffer.from(String(input.code||'')),expected=Buffer.from(challenge.code);if(candidate.length!==expected.length||!timingSafeEqual(candidate,expected))fail('Invalid local verification code.');challenges.delete(input.challenge_id);const token=randomBytes(32).toString('hex');sessions.set(token,{id:challenge.id,expires:Date.now()+8*3600000});res.setHeader('Set-Cookie',`${cookie}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);return send(200,{ok:true});
   }
   if(route==='/api/local-auth/logout'&&req.method==='POST'){const value=session(req.headers.cookie,false);if(value)sessions.delete(value.token);res.setHeader('Set-Cookie',`${cookie}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);return send(200,{ok:true});}
   if(route==='/api/local-auth/user'&&req.method==='GET')return send(200,query({operation:'user'},req.headers.cookie));
   if(route==='/api/local-query'&&req.method==='POST')return send(200,query(input,req.headers.cookie));
   if(route==='/api/locations'&&req.method==='GET')return send(200,{suggestions:validation.towns.filter(t=>t.toLowerCase().includes((url.searchParams.get('q')||'').toLowerCase())).map(label=>({label}))});
   if(route==='/api/enquiries'&&req.method==='POST'){const p=validation.enquirySchema.parse(input);const prior=p.idempotency_key&&table('contact_enquiries').find(row=>row.idempotency_key===p.idempotency_key);if(prior){if(['name','email','phone','subject','category','message'].some(key=>prior[key]!==p[key]))fail('This enquiry could not be retried with different details.',409);return send(200,{reference:prior.reference});}const row=add('contact_enquiries',{...p,reference:'LOCAL-ENQ-'+randomUUID().slice(0,8),status:'new'});adminNotice('Local contact enquiry '+row.reference,'/contact-enquiries?record='+row.id);return send(201,{reference:row.reference});}
   const profile=session(req.headers.cookie).profile;
   if(route==='/api/requests'&&req.method==='POST'){
    if(!String(profile.full_name||'').trim()||!(profile.email||profile.phone))fail('Complete your verified customer profile first.',409);
    const p=validation.rideSchema.parse(input);if(!/^[0-9a-f-]{36}$/i.test(input.idempotency_key||''))fail('A request idempotency key is required.');const old=table('ride_requests').find(r=>r.customer_id===profile.id&&r.idempotency_key===input.idempotency_key);if(old){if(JSON.stringify(old.input)!==JSON.stringify(p))fail('This request key already belongs to different journey details.',409);return send(200,{request:{id:old.id,reference:old.reference}});}
    const row=add('ride_requests',{...p,input:p,idempotency_key:input.idempotency_key,customer_id:profile.id,reference:'LOCAL-REQ-'+randomUUID().slice(0,8).toUpperCase(),passenger_count:p.adults+p.children,status:'submitted'});history(row,'ride_requests',null);adminNotice('New ride request '+row.reference,'/ride-requests?record='+row.id);notice(profile,'Request received '+row.reference,'/account/requests');return send(201,{request:{id:row.id,reference:row.reference}});
   }
   if(route==='/api/quotations'&&req.method==='POST'){
    const quote=own(profile,'quotations',input.id);if(typeof input.accept!=='boolean'||quote.status!=='sent'||new Date(quote.valid_until)<=new Date())fail('This quotation is not open for a response.');
    if(input.accept){const prior=quote.status;store.manage({action:'preview_accept_quote',id:quote.id});history(quote,'quotations',prior);}else{quote.status='rejected';store.find('ride_requests',quote.request_id).status='under_review';history(quote,'quotations','sent');}
    adminNotice(profile.full_name+' '+(input.accept?'accepted':'rejected')+' '+quote.reference,'/quotations?record='+quote.id);notice(profile,'Quotation '+(input.accept?'accepted':'rejected')+' '+quote.reference,'/account/quotations');return send(200,{ok:true});
   }
   if(route==='/api/bookings'&&req.method==='POST'){const b=own(profile,'trip_bookings',input.id);if(['completed','cancelled','dropped_off'].includes(b.status)||String(input.reason||'').trim().length<3)fail('This booking cannot be cancelled or the reason is missing.');b.cancellation_requested_at=now();b.cancellation_reason=String(input.reason).slice(0,2000);adminNotice('Cancellation review requested '+b.reference,'/bookings?record='+b.id);return send(200,{ok:true});}
   if(route==='/api/account/complete-profile'&&req.method==='POST'){
    const {full_name}=validation.customerProfileCompletionSchema.parse(input);
    if(!(profile.email||profile.phone))fail('Verify your email or phone before completing your profile.',403);
    if(!String(profile.full_name||'').trim())Object.assign(profile,{full_name,updated_at:now()});
    return send(200,{ok:true});
   }
   if(route==='/api/account'&&req.method==='PATCH'){Object.assign(profile,validation.profileSchema.parse(input),{updated_at:now()});return send(200,{ok:true});}
   if(route==='/api/account/feedback'&&req.method==='POST'){submitFeedback(profile,input);return send(201,{ok:true});}
   if(route==='/api/account/feedback'&&req.method==='DELETE'){const {revision}=validation.feedbackWithdrawalSchema.parse(input);if(!withdrawFeedback(profile,revision))fail('This feedback has changed. Refresh your account and try again.',409);return send(200,{ok:true});}
   if(route==='/api/account'&&req.method==='DELETE'){profile.deletion_requested_at=now();const prior=ownFeedback(profile);if(prior)withdrawFeedback(profile,prior.revision);adminNotice('Local account deletion review requested','/customers?record='+profile.id);return send(200,{ok:true});}
   if(route==='/api/account/export'&&req.method==='GET'){
    const fields=['full_name','email','phone','whatsapp','country','notification_method','created_at','deletion_requested_at','data_access_requested_at'];
    const exportProfile=Object.fromEntries(fields.map(key=>[key,profile[key]??null]));
    res.setHeader('Content-Disposition','attachment; filename="mahimaps-account-data.json"');
    res.setHeader('X-Robots-Tag','noindex,nofollow');
    return send(200,{exported_at:now(),profile:exportProfile,requests:query({table:'ride_requests'},req.headers.cookie).data,quotations:query({table:'quotations'},req.headers.cookie).data,bookings:customerRpc('customer_bookings',profile,{}),history:customerRpc('customer_history',profile,{request_uuid:null}),feedback:feedbackProjection(ownFeedback(profile))});
   }
   if(route==='/api/notifications'){
    const rows=table('notifications').filter(n=>n.recipient_id===profile.id);if(req.method==='POST')for(const n of rows)if(!input.id||n.id===input.id)n.read=true;
    const page=Math.max(1,Number(url.searchParams.get('page'))||1);return send(200,{notifications:rows.slice((page-1)*20,page*20),reads:rows.filter(n=>n.read).map(n=>({notification_id:n.id})),has_more:page*20<rows.length,unread_count:rows.filter(n=>!n.read).length});
   }
   fail('This endpoint is unavailable in isolated local testing.',404);
  }catch(e){send(e.status||400,{error:e.issues?'Please check the submitted fields.':e.message,issues:e.issues})}
 }
 function publicFile(route){const id=route.split('/').pop();const media=table('media_assets').find(m=>m.url==='/preview-file/'+id&&m.published&&!m.archived_at);return media?store.files.get('local-preview/'+id):null}
 function financialRows(from='',to=''){
  const positive=value=>value>0n?value:0n;
  return table('trips').filter(t=>{const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo'}).format(new Date(t.departure_at));return (!from||date>=from)&&(!to||date<=to)}).map(t=>{
   const cost=table('trip_finances').find(f=>f.trip_id===t.id)||{currency:'LKR',driver_cost_minor:0,other_cost_minor:0,commission_method:'manual',commission_value:0};
   const bookings=table('trip_bookings').filter(b=>b.trip_id===t.id&&b.status!=='cancelled');
   const expected=bookings.filter(b=>table('quotations').some(q=>q.id===b.quotation_id&&q.status==='accepted')).reduce((n,b)=>n+BigInt(b.price_minor||0),0n);
   const collected=table('payments').filter(p=>table('trip_bookings').some(b=>b.id===p.booking_id&&b.trip_id===t.id)&&p.currency===cost.currency).reduce((n,p)=>n+(p.kind==='refund'?-1n:1n)*BigInt(p.amount_minor),0n);
   const driver=BigInt(cost.driver_cost_minor),other=BigInt(cost.other_cost_minor),paid=table('driver_payouts').filter(p=>p.trip_id===t.id&&p.currency===cost.currency).reduce((n,p)=>n+BigInt(p.amount_minor),0n);
   const rate=String(cost.commission_value||0).split('.'),scaled=BigInt(rate[0])*10000n+BigInt((rate[1]||'').padEnd(4,'0'));
   const target=cost.commission_method==='fixed'?BigInt(cost.commission_value):cost.commission_method==='percentage'?((driver+other)*scaled+500000n)/1000000n:null;
   return {id:t.id,trip_id:t.id,reference:t.reference,status:t.status,departure_at:t.departure_at,currency:cost.currency,driver_cost_minor:String(driver),other_cost_minor:String(other),expected_revenue_minor:String(expected),collected_minor:String(collected),outstanding_minor:String(positive(expected-collected)),driver_obligation_minor:String(driver-paid),paid_to_driver_minor:String(paid),estimated_margin_minor:String(expected-driver-other),collected_less_total_cost_minor:String(collected-driver-other),realized_margin_minor:t.status==='completed'?String(collected-driver-other):null,commission_method:cost.commission_method,commission_value:cost.commission_value,target_commission_minor:target===null?null:String(target)};
  });
 }
 const snapshot=store.snapshot;store.snapshot=(from='',to='')=>{const state=snapshot(from,to);state.shared_local_testing=true;const reports=financialRows(from,to),groups=new Map();for(const row of reports){let group=groups.get(row.currency);if(!group){group={currency:row.currency,expected_revenue_minor:'0',collected_minor:'0',outstanding_minor:'0',driver_obligation_minor:'0',estimated_margin_minor:'0',realized_margin_minor:'0'};groups.set(row.currency,group)}for(const key of Object.keys(group).filter(k=>k.endsWith('_minor')))group[key]=String(BigInt(group[key])+BigInt(row[key]||0))}state.finances=reports;state.dashboard.finances=[...groups.values()];return state};
 for(const quote of table('quotations')){if(!quote.snapshot)quoteSnapshot(quote);if(quote.status!=='draft')quote.delivered_at||=quote.created_at;}
 persist();
 return {handle,query,persist,reset,manage,publicFile,adminFeedback,adminNotifications:()=>table('notifications').filter(n=>!n.recipient_id)};
}
