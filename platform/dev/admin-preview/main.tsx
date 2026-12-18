declare const __MAHI_SHARED_TESTING__:boolean;
import {adminModules,feedbackQueueQuery,feedbackQueueDataSchema,type FeedbackQueueData} from '../../apps/admin/components/admin-navigation';
import {FeedbackModeration} from '../../apps/admin/components/feedback-moderation';
import {SeoWorkspace,SecurityWorkspace,IntegrationWorkspace,filterWorkspaceRows} from '../../apps/admin/components/admin-workspaces';
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import '@fontsource-variable/manrope';
import '../../apps/admin/app/globals.css';
import './preview.css';
import {modules} from '@mahimaps/core/modules.ts';
import {AdminShell,AdminTable,AdminToolbar,CategoryNavigation,CategoryWorkspace,GalleryGrid,type Query} from '../../apps/admin/components/admin-presentation';
import {DashboardView} from '../../apps/admin/components/dashboard-view';
import {RecordDetails} from '../../apps/admin/components/record-view';
import {Editor,RecordActions,SettingsForm,FinanceForm,AdminUsers,AdminRole,RedirectEditor,manage} from '../../apps/admin/components/editor';
import {TripBuilder,type RequestRecord} from '../../apps/admin/components/trip-builder';
import {Export,PrintManifest} from '../../apps/admin/components/export';
import {MediaUpload} from '../../apps/admin/components/media-upload';
import {MediaActions} from '../../apps/admin/components/media-actions';
import {ContentPreview} from '../../apps/admin/components/content-preview';
import {Documents} from '../../apps/admin/components/documents';
import {PaymentEvidence} from '../../apps/admin/components/evidence';
import {NotificationList} from '@mahimaps/core/notifications.tsx';
type Row=Record<string,unknown>;
type Snapshot={records:Record<string,Row[]>;dashboard:{metrics:Record<string,number>;finances:Record<string,number|string>[]};date:string;notes:Row[];documents:Row[];stops:Row[];finances:Row[];redirects:Row[]};
async function api(path:string,method='GET'){const r=await fetch(path,{method,headers:method==='GET'?{}:{'Content-Type':'application/json'},...(method==='GET'?{}:{body:'{}'})});if(!r.ok)throw new Error((await r.json()).error);return r.json()}
function RequestEditor({date}:{date:string}){const[message,setMessage]=useState(''),[kind,setKind]=useState('shared');return <form className="admin-form" onSubmit={async e=>{e.preventDefault();try{const values=Object.fromEntries(new FormData(e.currentTarget));const saved=await manage('save_request',values);location.assign('/ride-requests?record='+saved.result)}catch(e){setMessage(e instanceof Error?e.message:'Preview request failed')}}}><h2>Create a sample ride request</h2><p>Fictional travel requirements only. No customer account or notification will be created externally.</p><div className="form-grid"><label>Journey type<select name="kind" value={kind} onChange={e=>setKind(e.target.value)}><option value="shared">Shared taxi</option><option value="private">Private transfer</option></select></label><label>Adults<input name="adults" type="number" min="1" max="20" defaultValue="1" required/></label><label>Pickup town<input name="pickup_town" required maxLength={150}/></label><label>Destination town<input name="destination_town" required maxLength={150}/></label><label>Travel date<input name="travel_date" type="date" defaultValue={date} required/></label><label>Pickup time<input name="pickup_time" type="time" defaultValue="08:00" required/></label></div>{kind==='shared'&&<label className="check"><input type="checkbox" name="shared_consent" required/>Sample traveller agreed to shared transportation</label>}<button className="button">Create sample request</button><p role="alert">{message}</p></form>}
function TripDetail({record,state}:{record:Row;state:Snapshot}){const id=record.id;const stops=state.stops.filter(s=>s.trip_id===id);const bookings=state.records.bookings.filter(b=>b.trip_id===id);return <><section className="admin-form"><h2>Ordered journey stops</h2><AdminTable rows={stops} module="trip-stops"/><h2>Independent bookings</h2><AdminTable rows={bookings} module="bookings"/>{record.status==='confirmed'&&<details className="driver-manifest"><summary>Sample driver manifest</summary><PrintManifest/>{stops.map(s=><p key={String(s.id)}>{String(s.position)} · {String(s.kind)} · {String(s.town)} · {String(s.arrival_at)}</p>)}<p>Fictional local records only. Do not share as a real trip.</p></details>}</section>{!['confirmed','completed','cancelled','in_progress'].includes(String(record.status))&&<a className="button secondary" href={'/'+(record.kind==='shared'?'shared-trips':'private-trips')+'?create=1&record='+record.id}>Edit planning trip</a>}</>}

function PreviewFeedbackQueue({q}:{q:Query}){
 const {status,page}=feedbackQueueQuery(q.status,q.page);
 const [result,setResult]=useState<{data:FeedbackQueueData|null;loading:boolean}>({data:null,loading:true});
 useEffect(()=>{
  if(!__MAHI_SHARED_TESTING__)return;
  const abort=new AbortController();
  void (async()=>{
   try{
    const reply=await fetch('/api/feedback?'+new URLSearchParams({status,page:String(page)}),{cache:'no-store',signal:abort.signal});
    if(!reply.ok)throw new Error('Feedback unavailable');
    const data=feedbackQueueDataSchema.parse(await reply.json());
    if(!abort.signal.aborted)setResult({data,loading:false});
   }catch{if(!abort.signal.aborted)setResult({data:null,loading:false});}
  })();
  return ()=>abort.abort();
 },[status,page]);
 if(!__MAHI_SHARED_TESTING__)return <div className="empty"><p>Customer feedback isn’t available in the standalone Admin preview.</p><p>Use <code>npm run dev:local</code> to test submissions from My Account in the shared preview.</p></div>;
 return <FeedbackModeration queue={result.data} loading={result.loading} status={status} page={page}/>;
}
function PreviewContent({state,module,q}:{state:Snapshot;module:string;q:Query}){
 const mod=adminModules[module];const[message,setMessage]=useState('');
 if(!mod)return <section className="empty"><h1>Preview page not found</h1><a href="/">Return to dashboard</a></section>;
 const all=state.records[module]||(module==='hero-content'?state.records['website-settings']:[])||[],record=q.record?all.find(r=>r.id===q.record):undefined;
 const run=async(action:string,id:string)=>{try{await manage(action,{}, {id});location.reload()}catch(e){setMessage(e instanceof Error?e.message:'Preview operation failed')}};
 let content:React.ReactNode;
 if(module==='dashboard')content=<><DashboardView data={{...state.dashboard,requests:state.records['ride-requests'],trips:[...state.records['shared-trips'],...state.records['private-trips']],trend:state.records.bookings,payments:state.records.payments}} role="owner" from={q.from} to={q.to}/></>;
 else if(module==='website-content'||module==='settings')content=<CategoryWorkspace category={module==='website-content'?'content':'settings'} role="owner" counts={Object.fromEntries(Object.entries(state.records).map(([key,rows])=>[key,rows.length]))}/>;
 else if(module==='customer-feedback')content=<PreviewFeedbackQueue q={q}/>;
 else if(module==='finance')content=<><DashboardView data={state.dashboard} role="owner" financeOnly/><div className="module-links"><a href="/payments">Payments & refunds</a><a href="/driver-payouts">Driver payouts</a><a href="/financial-reports">Costs, commission & reports</a></div></>;
 else if(module==='security-settings')content=<SecurityWorkspace accountManagement={false}/>;
 else if(module==='integration-settings')content=<IntegrationWorkspace status={{'Sample Supabase (disconnected)':false,'Sample Turnstile (disconnected)':false,'Sample Twilio (no delivery)':false,'Sample SMTP (no delivery)':false}}/>;
 else if(module==='seo-management')content=<SeoWorkspace rows={state.records['seo-management']} q={q} redirects={state.redirects}/>;
 else if(module==='notifications')content=<NotificationList/>;
 else if(q.create&&['shared-trips','private-trips'].includes(module)){
  const activeRequests=new Set(record?state.records.bookings.filter(b=>b.trip_id===record.id&&b.status!=='cancelled').map(b=>b.request_id):[]);
  const initial=record?{...record,request_ids:[...activeRequests],stops:state.stops.filter(s=>s.trip_id===record.id&&activeRequests.has(s.request_id)).map(s=>({request_id:s.request_id,kind:s.kind,arrival_at:s.arrival_at}))}:undefined;
  content=<TripBuilder requests={state.records['ride-requests'].filter(r=>activeRequests.has(r.id)||['submitted','under_review','finding_driver','trip_proposed'].includes(String(r.status))) as unknown as RequestRecord[]} drivers={state.records.drivers as {id:string;full_name:string}[]} vehicles={state.records.vehicles as {id:string;make_model:string;registration:string;passenger_capacity:number}[]} privateMode={module==='private-trips'} initial={initial as React.ComponentProps<typeof TripBuilder>['initial']}/>;
 }else if(q.create&&module==='ride-requests')content=<RequestEditor date={state.date}/>;
 else if(q.create&&mod.fields)content=<Editor module={module}/>;
 else if(q.record){
  if(!record)content=<div className="empty">Sample record not found. <a href={'/'+module}>Return to list</a></div>;
  else{
   const editModule=mod.table==='content_entries'?Object.keys(modules).find(key=>modules[key].kind===record.kind)||module:mod.table==='media_assets'?'gallery':module;
   content=<><a className="text-link" href={'/'+module}>Back to {mod.label}</a>{mod.table==='content_entries'&&<ContentPreview record={record}/>}<h2 style={{marginTop:25}}>Record details</h2><RecordDetails record={record}/>{(mod.fields&&!['payments','driver-payouts'].includes(module)||['content_entries','media_assets'].includes(mod.table||''))&&<Editor key={String(record.id)} module={editModule} record={record}/>}
   {mod.table==='media_assets'&&<MediaActions id={String(record.id)} images={state.records.gallery.map(r=>({id:String(r.id),title:String(r.title)}))}/>}
   {['ride-requests','shared-trips','private-trips','bookings','quotations','delivery-logs'].includes(module)&&<RecordActions module={module} id={String(record.id)} status={String(record.status||record.state||'')}/>}
   {module==='quotations'&&record.status==='sent'&&<section className="notice"><h3>Simulate the customer response</h3><p>This affects only the fictional local booking; it does not sign in as a real customer.</p><button className="button secondary" onClick={()=>run('preview_accept_quote',String(record.id))}>Simulate customer acceptance</button><p role="status">{message}</p></section>}
   {['shared-trips','private-trips'].includes(module)&&<TripDetail record={record} state={state}/>}
   {module==='ride-requests'&&<section className="admin-form"><h2>Local notes</h2>{state.notes.filter(n=>n.request_id===record.id).map(n=><p key={String(n.id)}>{String(n.note)}</p>)}<h2>Related quotations and bookings</h2><AdminTable rows={state.records.quotations.filter(r=>r.request_id===record.id)} module="quotations"/><AdminTable rows={state.records.bookings.filter(r=>r.request_id===record.id)} module="bookings"/></section>}
   {['drivers','vehicles'].includes(module)&&<><Documents id={String(record.id)} vehicle={module==='vehicles'} documents={state.documents.filter(d=>d.resource_id===record.id)}/><section className="admin-form"><h2>Assigned sample trips</h2><AdminTable rows={[...state.records['shared-trips'],...state.records['private-trips']].filter(t=>t[module==='drivers'?'driver_id':'vehicle_id']===record.id)} module="shared-trips"/></section></>}
   {module==='customers'&&<section className="admin-form"><h2>Customer journey history</h2><AdminTable rows={state.records['ride-requests'].filter(r=>r.customer_id===record.id)} module="ride-requests"/><h2>Booking history</h2><AdminTable rows={state.records.bookings.filter(r=>r.customer_id===record.id)} module="bookings"/></section>}{module==='payments'&&Boolean(record.evidence_path)&&<PaymentEvidence path={String(record.evidence_path)}/>} {module==='admin-users'&&<AdminRole id={String(record.id)} role={String(record.role)} active={Boolean(record.active)}/>}</>;
  }
 }else if(['website-settings','hero-content'].includes(module))content=<SettingsForm entries={all} section={module==='hero-content'?'hero':q.section||'contact'}/>;
 else if(module==='financial-reports')content=<><DashboardView data={{finances:state.dashboard.finances}} role="owner" financeOnly/><section className="admin-form"><h2>Sample trip costs</h2><AdminTable rows={state.finances} module="financial-reports"/></section><FinanceForm/></>;
 else{
  let rows=all.filter(r=>!q.q||JSON.stringify(r).toLowerCase().includes(q.q.toLowerCase()));if(q.phase&&['shared-trips','private-trips'].includes(module)){const stages:Record<string,string[]>={draft:['draft','planning','driver_assigned','awaiting_customer_confirmations','ready_to_confirm'],upcoming:['confirmed'],active:['in_progress'],completed:['completed'],cancelled:['cancelled']};rows=rows.filter(r=>!stages[q.phase!]||stages[q.phase!].includes(String(r.status)));if(q.phase==='upcoming')rows=rows.filter(r=>String(r.departure_at)>=new Date().toISOString());}if(q.category&&module==='drivers')rows=rows.filter(r=>state.records.vehicles.some(v=>v.driver_id===r.id&&String(v.category).toLowerCase().includes(q.category!.toLowerCase())));if(q.status)rows=rows.filter(r=>(r.status||r.state)===q.status);if(q.travel)rows=rows.filter(r=>r.travel_date===q.travel);if(q.pickup)rows=rows.filter(r=>String(r.pickup_town).toLowerCase().includes(q.pickup!.toLowerCase()));if(q.destination)rows=rows.filter(r=>String(r.destination_town).toLowerCase().includes(q.destination!.toLowerCase()));if(q.passengers)rows=rows.filter(r=>Number(r.passenger_count)===Number(q.passengers));if(q.flexible)rows=rows.filter(r=>String(r.flexible)===q.flexible);if(q.from)rows=rows.filter(r=>String(r.created_at).slice(0,10)>=q.from!);if(q.to)rows=rows.filter(r=>String(r.created_at).slice(0,10)<=q.to!);rows.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))*(q.sort==='oldest'?1:-1));
  rows=filterWorkspaceRows(rows,{...q,q:undefined,category:module==='drivers'?undefined:q.category});if(['gallery','media-library'].includes(module)&&q.published!=='archived')rows=rows.filter(r=>!r.archived_at);const page=Math.max(1,Number(q.page)||1),current=rows.slice((page-1)*25,page*25);
  content=<><AdminToolbar q={q} module={module}/><div className="section-heading"><p>{rows.length} sample records</p><Export rows={current} name={'local-preview-'+module}/></div>{['gallery','media-library'].includes(module)?<GalleryGrid rows={current} module={module}/>:<AdminTable rows={current} module={module}/>}<div className="pagination">{page>1?<a href={'?'+new URLSearchParams({...q,page:String(page-1)})}>Previous page</a>:<span/>}<span>Page {page}</span>{page*25<rows.length&&<a href={'?'+new URLSearchParams({...q,page:String(page+1)})}>Next page</a>}</div>{['gallery','media-library'].includes(module)&&<section id="upload"><MediaUpload/></section>}{module==='admin-users'&&<AdminUsers/>}{module==='seo-management'&&<><RedirectEditor/><section className="admin-form"><h2>Local redirect samples</h2><RecordDetails record={{redirects:state.redirects}}/></section></>}</>;
 }
 const create=Boolean(module==='ride-requests'||mod.fields&&!['gallery','contact-enquiries'].includes(module)||['shared-trips','private-trips'].includes(module));
 return <><div className="admin-title"><div><p className="eyebrow">ADMIN WORKSPACE</p><h1>{mod.label}</h1><p>Manage your journeys, people and business with clarity.</p></div>{!q.create&&!q.record&&create&&<a className="button" href={'/'+module+'?create=1'}>{module==='ride-requests'?'Create sample request':module==='shared-trips'?'Build shared trip':module==='private-trips'?'Build private trip':mod.action==='send_quotation'?'Create quotation':mod.action?'Record transaction':'Add new'}</a>}</div><CategoryNavigation active={module} role="owner" q={q}/>{content}</>;
}
function App(){
 const[state,setState]=useState<Snapshot|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{api('/api/preview/state'+location.search).then(setState).catch(e=>setError(e.message)).finally(()=>setLoading(false));const timer=__MAHI_SHARED_TESTING__?setInterval(()=>{if(!document.hidden)api('/api/preview/state'+location.search).then(setState).catch(()=>{})},5000):undefined;const external=(event:MouseEvent)=>{const link=(event.target as Element).closest?.('a');if(link?.href&&new URL(link.href).origin!==location.origin){event.preventDefault();setError('External destinations are disabled in Local Preview Mode.')}};document.addEventListener('click',external);return()=>{clearInterval(timer);document.removeEventListener('click',external)}},[]);
 const enter=async()=>{try{await api('/api/preview/session','POST');location.assign('/')}catch(e){setError(e instanceof Error?e.message:'Preview session unavailable')}};
 const logout=async()=>{await api('/api/preview/session','DELETE');location.assign('/login')};
 const reset=async()=>{if(!window.confirm(__MAHI_SHARED_TESTING__?'Reset the shared local test database, uploads and customer sessions?':'Reset only the temporary local preview records and uploaded samples?'))return;await api('/api/preview/reset','POST');location.assign('/')};
 const key=location.pathname.split('/')[1]||'dashboard',q=Object.fromEntries(new URLSearchParams(location.search)) as Query;
 return <div className="preview-root"><div className="preview-ribbon"><strong>Local Preview Mode</strong><span>{__MAHI_SHARED_TESTING__?'Shared Local Testing · persisted isolated data · no emails or SMS':'Fictional data · temporary storage · no emails or SMS · production disconnected'}</span>{state&&<button onClick={reset}>Reset sample data</button>}</div>{loading?<main className="auth-card">Loading isolated preview…</main>:state?<AdminShell active={key} role="owner" actions={<><span className="badge">Sample owner</span><button className="text-button" onClick={logout}>Exit preview</button></>}>{error&&<p role="alert">{error}</p>}<PreviewContent key={location.href} state={state} module={key} q={q}/></AdminShell>:<main className="login-shell"><div className="login-brand">MahiMaps <span>Local Preview</span></div><section className="auth-card"><p className="eyebrow">DEVELOPMENT ONLY</p><h1>Review your admin workspace</h1><p>Start a temporary local preview session to inspect the existing dashboard, forms and workflows using fictional sample data.</p><p>No Supabase, Twilio, Turnstile or email credentials are loaded. This is separate from production administrator sign-in.</p><button className="button" onClick={enter}>Enter Local Preview</button><p>{__MAHI_SHARED_TESTING__?'This admin uses the same isolated local data as the customer website. Edits persist locally until reset.':'Uploaded files and edits stay in memory until you reset or stop the preview. Use sample information only.'}</p>{error&&!error.includes('Enter the local preview')&&<p role="alert">{error}</p>}</section></main>}</div>
}
createRoot(document.getElementById('root')!).render(<App/>);
