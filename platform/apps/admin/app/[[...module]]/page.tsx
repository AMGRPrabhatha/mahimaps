import {adminModules,categories,feedbackQueueQuery,feedbackQueueDataSchema,type FeedbackQueueData} from '../../components/admin-navigation';
import {FeedbackModeration} from '../../components/feedback-moderation';
import {SeoWorkspace,SecurityWorkspace,IntegrationWorkspace} from '../../components/admin-workspaces';
import {PaymentEvidence} from '../../components/evidence';
import {DashboardAnalytics} from '../../components/dashboard';
import {RecordDetails,RelatedRecords} from '../../components/record-details';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import {AdminShell,AdminTable as Table,AdminToolbar as Toolbar,CategoryNavigation,CategoryWorkspace,GalleryGrid} from '../../components/admin-presentation';
import { configured, admin, user } from '@mahimaps/core/server.ts';
import { modules } from '@mahimaps/core/modules.ts';
import { NotificationList } from '@mahimaps/core/notifications.tsx';
import { SignOut } from '@mahimaps/core/auth-form.tsx';
import { Editor, RecordActions, SettingsForm, AdminUsers, FinanceForm, AdminRole, RedirectEditor } from '../../components/editor';
import { TripBuilder, type RequestRecord } from '../../components/trip-builder';
import { Export, PrintManifest } from '../../components/export';
import {PreviewLink} from '../../components/preview-link';
import {ContentPreview} from '../../components/content-preview';
import {MediaActions} from '../../components/media-actions';
import { Documents } from '../../components/documents';
import { MediaUpload } from '../../components/media-upload';
export const dynamic = 'force-dynamic';
type Params = {
    module?: string[];
};
type Query = {
    page?: string;
    q?: string;
    status?: string;
    from?: string;
    to?: string;
    sort?: string;
    record?: string;
    create?: string;
    travel?:string;pickup?:string;destination?:string;passengers?:string;flexible?:string;driver?:string;category?:string;verified?:string;published?:string;method?:string;section?:string;kind?:string;completeness?:string;indexability?:string;phase?:string;
};
export default async function AdminPage({ params, searchParams }: {
    params: Promise<Params>;
    searchParams: Promise<Query>;
}) {
    const { module: parts } = await params;
    const key = parts?.[0] || 'dashboard';
    if (parts && parts.length > 1 || !adminModules[key])
        notFound();
    if (!configured())
        return <main className="auth-card"><h1>Operations setup required</h1><p>Connect a staging Supabase project and configure an invited owner account to open the admin application.</p><p>No customer, driver or financial records are available without authentication.</p><Link className="button" href="/login">Administrator sign in</Link></main>;
    const base = await user().catch(() => null);
    if (!base)
        redirect('/login');
    const level = await base.client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (level.data?.currentLevel !== 'aal2')
        redirect('/mfa');
    const session = await admin().catch(() => null);
    if (!session)
        return <main className="auth-card"><h1>Administrator invitation required</h1><p>Your account is not authorized for MahiMaps operations.</p><SignOut /></main>;
    const mod = adminModules[key];
    if (!mod.roles.includes(session.role)) {
        if (key === 'dashboard')
            redirect('/' + Object.keys(modules).find(k => modules[k].roles.includes(session.role)));
        return <Shell active={key} role={session.role}><div className="empty">Your role does not have access to this module.</div></Shell>;
    }
    const q = await searchParams;
    let content: React.ReactNode;
    const { client } = session;
    if (key === 'dashboard') {
        content=<DashboardAnalytics from={q.from} to={q.to}/>;
    }
    else if (key === 'website-content' || key === 'settings') {
        const category=key==='website-content'?'content':'settings';
        const counts:Record<string,number>={};const group=categories.find(c=>c.key===category);const cache=new Map<string,number>();
        for(const name of group?.items||[]){const item=adminModules[name];if(!item?.table||!item.roles.includes(session.role))continue;const source=item.table+':'+(item.kind||'');if(!cache.has(source)){let counter=client.from(item.table).select('id',{count:'exact',head:true});if(item.kind)counter=counter.eq('kind',item.kind);const{count,error}=await counter;if(error)throw error;cache.set(source,count||0)}counts[name]=cache.get(source)!;}
        content=<CategoryWorkspace category={category} role={session.role} counts={counts}/>;
    }
    else if (key === 'customer-feedback') {
        const { status, page } = feedbackQueueQuery(q.status, q.page);
        let queue: FeedbackQueueData | null = null;
        try {
            const { data, error } = await client.rpc('admin_customer_feedback', { status_filter: status, page_number: page });
            if (!error) {
                const safe = feedbackQueueDataSchema.safeParse(data);
                if (safe.success) queue = safe.data;
            }
        } catch { /* Leave the moderation workspace usable with an inline retry. */ }
        content = <FeedbackModeration queue={queue} status={status} page={page}/>;
    }
    else if(key==='finance') content=<><DashboardAnalytics from={q.from} to={q.to} financeOnly/><div className="module-links"><Link href="/payments">Payments & refunds</Link><Link href="/driver-payouts">Driver payouts</Link><Link href="/financial-reports">Costs, commission & reports</Link></div></>;
    else if(key==='security-settings') content=<SecurityWorkspace/>;
    else if(key==='integration-settings') content=<IntegrationWorkspace status={{'Supabase authentication':Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),'Turnstile':Boolean(process.env.TURNSTILE_SECRET_KEY),'Twilio':Boolean(process.env.TWILIO_ACCOUNT_SID),'SMTP / email':Boolean(process.env.SMTP_HOST)}}/>;
    else if(key==='seo-management') {
        const {data,error}=await client.from('content_entries').select('*').order('updated_at',{ascending:false}).limit(1000);
        if(error)throw error;
        content=<><SeoWorkspace rows={data||[]} q={q}/>{data?.length===1000&&<p className="notice">Showing the latest 1,000 content records. Use the original content categories to inspect older entries.</p>}</>;
    }
    else if (key === 'notifications')
        content = <NotificationList />;
    else if (['shared-trips', 'private-trips'].includes(key) && q.create) {
        const [{ data: queue, error }, { data: drivers, error: driverError }, { data: vehicles, error: vehicleError }] = await Promise.all([client.from('ride_requests').select('*').in('status', ['submitted', 'under_review', 'finding_driver', 'trip_proposed']).order('travel_date').limit(200), client.from('drivers').select('id,full_name').eq('active', true), client.from('vehicles').select('id,make_model,registration,passenger_capacity').eq('active', true)]);
        if (error || driverError || vehicleError)
            throw error || driverError || vehicleError;
        const requests = (queue || []) as RequestRecord[];
        let initial;
        if (q.record) {
            const id = z.uuid().parse(q.record);
            const [{ data: trip, error: tripError }, { data: bookings, error: bookingError }, { data: stops, error: stopError }] = await Promise.all([client.from('trips').select('*').eq('id', id).eq('kind', key === 'private-trips' ? 'private' : 'shared').maybeSingle(), client.from('trip_bookings').select('id,request_id').eq('trip_id', id).neq('status', 'cancelled'), client.from('trip_stops').select('*').eq('trip_id', id).order('position')]);
            if (tripError || bookingError || stopError)
                throw tripError || bookingError || stopError;
            if (!trip)
                notFound();
            const bookingRequests = new Map((bookings || []).map(b => [b.id as string, b.request_id as string]));
            const linkedIds = [...bookingRequests.values()], present = new Set(requests.map(r => r.id));
            const missingIds = [...new Set(linkedIds.filter(id => !present.has(id)))];
            if (missingIds.length) {
                const { data: linked, error: linkedError } = await client.from('ride_requests').select('*').in('id', missingIds);
                if (linkedError)
                    throw linkedError;
                requests.push(...(linked || []) as RequestRecord[]);
            }
            initial = { ...trip, request_ids: linkedIds, stops: (stops || []).flatMap(s => { const request_id = bookingRequests.get(s.booking_id); return request_id ? [{ request_id, kind: s.kind as 'pickup' | 'dropoff', arrival_at: s.arrival_at }] : []; }) };
        }
        content = <TripBuilder requests={requests} drivers={drivers || []} vehicles={vehicles || []} privateMode={key === 'private-trips'} initial={initial}/>;
    }
    else if (key === 'financial-reports') {
        const { data, error } = await client.rpc('financial_report',{start_date:q.from||null,end_date:q.to||null});
        if (error)
            throw error;
        const reports = (data || []) as Record<string, unknown>[];
        const rows = [...reports].sort((a,b)=>(String(a.departure_at||'').localeCompare(String(b.departure_at||'')))*(q.sort==='oldest'?1:-1));
        content = <><Toolbar q={q} search={false}/><p className="notice">Expected revenue uses active accepted bookings. Collected revenue is payments less refunds. Collected less total cost is a cash collection measure; final realized margin is established after trip completion and cost reconciliation. Currencies remain separate.</p><Export rows={rows} name="financial-reports"/><Table rows={rows} module={key}/><FinanceForm /></>;
    }
    else if (q.create && mod.fields)
        content = <Editor module={key}/>;
    else if (q.record) {
        const record = z.uuid().safeParse(q.record);
        if (!record.success)
            notFound();
        let recordQuery=client.from(mod.table!).select('*').eq('id',record.data); if(mod.kind)recordQuery=recordQuery.eq('kind',mod.kind); if(['shared-trips','private-trips'].includes(key))recordQuery=recordQuery.eq('kind',key==='shared-trips'?'shared':'private'); const {data,error}=await recordQuery.single();
        if (error || !data)
            notFound();
        const row = data as Record<string, unknown>;
        content = <><Link className="text-link" href={'/' + key}>Back to {mod.label}</Link>{mod.table==='content_entries'&&<><PreviewLink id={record.data}/><ContentPreview record={row}/></>}<h2 style={{ margin: '25px 0' }}>Record details</h2><RecordDetails record={row}/>{key==='payments'&&typeof row.evidence_path==='string'&&row.evidence_path&&<PaymentEvidence path={row.evidence_path}/>} {key==='ride-requests'&&<RelatedRecords requestId={record.data}/>}{key==='customers'&&<CustomerHistory id={record.data}/>}{mod.table==='media_assets'&&<MediaManagement id={record.data}/>}{(mod.fields&&!['payments','driver-payouts'].includes(key)||mod.table==='content_entries'||mod.table==='media_assets')&&<Editor module={mod.table==='content_entries'?({'page':'website-pages','tour':'tour-packages','destination':'destinations','service':'services','testimonial':'testimonials','blog':'blog','faq':'faqs'} as Record<string,string>)[String(row.kind)]:mod.table==='media_assets'?'gallery':key} record={row}/>}{['drivers', 'vehicles'].includes(key) && <><ResourceDocuments id={record.data} vehicle={key === 'vehicles'}/><ResourceTrips id={record.data} vehicle={key==='vehicles'}/></>}{key === 'admin-users' && <AdminRole id={record.data} role={String(row.role)} active={Boolean(row.active)}/>}{['ride-requests','shared-trips','private-trips','quotations','bookings','delivery-logs'].includes(key)&&<RecordActions module={key} id={record.data} status={String(row.status||row.state||'')}/>}{['shared-trips', 'private-trips'].includes(key) && !['confirmed', 'in_progress', 'completed', 'cancelled'].includes(String(row.status)) && <Link className="button secondary" href={'/' + key + '?create=1&record=' + record.data}>Edit planning trip</Link>}{['shared-trips', 'private-trips'].includes(key) && <TripDetails id={record.data} confirmed={['confirmed', 'in_progress', 'completed'].includes(String(row.status))}/>}</>;
    }
    else {
        const page = Math.max(1, Math.min(10000, Number(q.page) || 1)), perPage = 25;
        let query = client.from(mod.table!).select('*', { count: 'exact' });
        if (mod.kind)
            query = query.eq('kind', mod.kind);
        if (key === 'shared-trips')
            query = query.eq('kind', 'shared');
        if (key === 'private-trips')
            query = query.eq('kind', 'private');
        const order = ['site_settings', 'content_entries'].includes(mod.table!) ? 'updated_at' : 'created_at';
        const sort = q.sort === 'oldest';
        query = query.order(order, { ascending: sort });
        if (q.status && ['ride_requests', 'trips', 'quotations', 'trip_bookings', 'content_entries', 'contact_enquiries'].includes(mod.table!))
            query = query.eq('status', q.status);
        if (q.from)
            query = query.gte(order, q.from+'T00:00:00+05:30');
        if (q.to)
            query = query.lte(order, q.to + 'T23:59:59+05:30');
        const searchFields: Record<string, string[]> = { ride_requests: ['reference', 'pickup_town', 'destination_town'], drivers: ['full_name', 'base_location', 'phone'], vehicles: ['registration', 'make_model'], profiles: ['full_name', 'email'], content_entries: ['title', 'slug'], media_assets: ['title', 'category'], contact_enquiries: ['name', 'email', 'reference'], payments:['reference'],driver_payouts:['reference'],audit_logs:['action','table_name'],notification_outbox:['recipient','template'],trips: ['reference'], quotations: ['reference'], trip_bookings: ['reference'] };
        if (q.q && searchFields[mod.table!]) {
            const safe = q.q.replace(/[^a-zA-Z0-9 @.+-]/g, '').slice(0, 100);
            query = query.or(searchFields[mod.table!].map(f => `${f}.ilike.%${safe}%`).join(','));
        }
        if(mod.table==='ride_requests'){if(q.travel)query=query.eq('travel_date',q.travel);if(q.pickup)query=query.ilike('pickup_town','%'+q.pickup.slice(0,100)+'%');if(q.destination)query=query.ilike('destination_town','%'+q.destination.slice(0,100)+'%');if(q.flexible==='true'||q.flexible==='false')query=query.eq('flexible',q.flexible==='true');if(q.passengers)query=query.eq('passenger_count',z.coerce.number().int().min(1).max(60).parse(q.passengers));}
        if(mod.table==='trips'&&q.phase){const stages:Record<string,string[]>={draft:['draft','planning','driver_assigned','awaiting_customer_confirmations','ready_to_confirm'],upcoming:['confirmed'],active:['in_progress'],completed:['completed'],cancelled:['cancelled']};if(stages[q.phase])query=query.in('status',stages[q.phase]);if(q.phase==='upcoming')query=query.gte('departure_at',new Date().toISOString());}
        if(key==='drivers'&&q.category){const{data:vehicles,error}=await client.from('vehicles').select('driver_id').ilike('category','%'+q.category.slice(0,100)+'%');if(error)throw error;query=query.in('id',(vehicles||[]).map(v=>v.driver_id));}
        if(mod.table==='notification_outbox'&&q.status)query=query.eq('state',q.status);
        if(['drivers','vehicles'].includes(key)&&['true','false'].includes(q.verified||''))query=query.eq('verified',q.verified==='true');
        if(['vehicles','media_assets'].includes(mod.table!)&&q.category)query=query.ilike('category','%'+q.category.slice(0,100)+'%');
        if(mod.table==='media_assets'){if(q.published==='archived')query=query.not('archived_at','is',null);else {query=query.is('archived_at',null);if(['true','false'].includes(q.published||''))query=query.eq('published',q.published==='true');}}
        if(key==='payments'&&['cash','bank_transfer'].includes(q.method||''))query=query.eq('method',q.method);
        const { data, error, count } = await query.range((page - 1) * perPage, page * perPage - 1);
        if (error)
            throw error;
        const rows = await enrichRows(data||[],key,client,session.role);
        content = <>{['website-settings','hero-content'].includes(key) ? <SettingsForm entries={rows} section={key==='hero-content'?'hero':q.section||'contact'}/> : <><Toolbar q={q} module={key}/><div className="section-heading"><p>{count ?? 0} records</p><Export rows={rows} name={key}/></div>{['gallery','media-library'].includes(key)?<GalleryGrid rows={rows} module={key}/>:<Table rows={rows} module={key}/>}<div className="pagination">{page > 1 ? <Link href={'?' + new URLSearchParams({ ...q, page: String(page - 1) })}>Previous page</Link> : <span />}<span>Page {page}</span>{page * perPage < (count || 0) && <Link href={'?' + new URLSearchParams({ ...q, page: String(page + 1) })}>Next page</Link>}</div></>}{['gallery', 'media-library'].includes(key) && <section id="upload"><MediaUpload /></section>}{key === 'admin-users' && <AdminUsers />}{key === 'seo-management' && <RedirectEditor />}{key === 'seo-management' && <p className="notice">Edit SEO titles and descriptions in Website Pages, Tour Packages, Destinations or Blog. Each published entry supplies its own metadata and canonical URL.</p>}</>;
    }
    return <Shell active={key} role={session.role}><div className="admin-title"><div><p className="eyebrow">ADMIN WORKSPACE</p><h1>{mod.label}</h1><p>Manage your journeys, people and business with clarity.</p></div>{!q.create && (!q.record) && (mod.fields && !['gallery', 'contact-enquiries'].includes(key) || ['shared-trips', 'private-trips'].includes(key)) && <Link href={'/' + key + '?create=1'} className="button">{key === 'shared-trips' ? 'Build shared trip' : key === 'private-trips' ? 'Build private trip' : mod.action === 'send_quotation' ? 'Create quotation' : mod.action ? 'Record transaction' : 'Add new'}</Link>}</div><CategoryNavigation active={key} role={session.role} q={q}/>{content}</Shell>;
}
function Shell({active,role,children}:{active:string;role:string;children:React.ReactNode}){return <AdminShell active={active} role={role} actions={<><span className="badge">{role}</span><SignOut/></>}>{children}</AdminShell>}
async function TripDetails({ id, confirmed }: {
    id: string;
    confirmed: boolean;
}) { const { client } = await admin(['owner', 'operations']); const [{ data: stops, error }, { data: bookings }] = await Promise.all([client.from('trip_stops').select('*').eq('trip_id', id).order('position'), client.from('trip_bookings').select('id,reference,status,customer_id,request_id,quotation_id,profiles(full_name,email,phone)').eq('trip_id', id)]); if (error)
    throw error; return <section className="admin-form"><h2>Ordered journey stops</h2><Table rows={stops || []} module="trip-stops"/><h2 style={{ marginTop: 30 }}>Independent bookings</h2><Table rows={bookings || []} module="bookings"/><p>Open each booking to review its own quotation, cancellation and payment status.</p>{confirmed ? <details className="driver-manifest"><summary>Private driver manifest — authorized operational use only</summary><p>Share only with the assigned driver for this confirmed trip.</p><PrintManifest />{stops?.filter(s=>bookings?.some(b=>b.id===s.booking_id&&b.status!=='cancelled')).map(s => { const booking = bookings?.find(b => b.id === s.booking_id); const profile = booking?.profiles as unknown as {
    full_name?: string;
    phone?: string;
}; return <p key={s.id}>{s.position + 1}. {s.kind} · {s.town} · {s.address}<br />{s.arrival_at}<br />{profile?.full_name} · {profile?.phone}</p>; })}</details> : <p className="notice">The private driver manifest becomes available after trip confirmation.</p>}</section>; }
async function ResourceDocuments({ id, vehicle }: {
    id: string;
    vehicle: boolean;
}) { const { client } = await admin(['owner', 'operations']); const { data, error } = await client.from(vehicle ? 'vehicle_documents' : 'driver_documents').select('*').eq(vehicle ? 'vehicle_id' : 'driver_id', id); if (error)
    throw error; return <Documents id={id} vehicle={vehicle} documents={data || []}/>; }

async function MediaManagement({id}:{id:string}){const{client}=await admin(['owner','content']);const{data,error}=await client.from('media_assets').select('id,title').is('archived_at',null).order('title').limit(300);if(error)throw error;return <MediaActions id={id} images={data||[]}/>;}

async function ResourceTrips({id,vehicle}:{id:string;vehicle:boolean}){const{client}=await admin(['owner','operations']);const{data,error}=await client.from('trips').select('id,reference,kind,status,departure_at,arrival_at').eq(vehicle?'vehicle_id':'driver_id',id).order('departure_at',{ascending:false}).limit(100);if(error)throw error;return <section className="admin-form"><h2>Assigned trip history</h2>{data?.length?data.map(t=><p key={t.id}><Link href={'/'+(t.kind==='shared'?'shared-trips':'private-trips')+'?record='+t.id}>{t.reference}</Link> · {t.status} · {t.departure_at}</p>):<p>No trips assigned yet.</p>}</section>;}

async function enrichRows(rows:Record<string,unknown>[],key:string,client:Awaited<ReturnType<typeof admin>>['client'],role:string){
 if(!rows.length)return rows;
 const tables:Record<string,string[]>={'ride-requests':['profiles'],quotations:['ride_requests','profiles'],bookings:['profiles','trips'],payments:['trip_bookings','profiles'],'driver-payouts':['trips'],drivers:['vehicles'],vehicles:['drivers'],'shared-trips':['drivers','vehicles'],'private-trips':['drivers','vehicles']};
 if(!tables[key])return rows;
 const allowed=(table:string)=>table==='profiles'?['owner','operations','support','finance'].includes(role):table==='trips'?['owner','operations','finance','support'].includes(role):['owner','operations'].includes(role);
 const lookup:Record<string,Record<string,unknown>[]>={};
 // Bound lookups to the foreign keys in the current page. No additional permissions or global dumps.
 for(const table of tables[key]){if(!allowed(table))continue;let ids:unknown[]=[];let column='id';
 if(table==='profiles')ids=rows.map(r=>r.customer_id||lookup.ride_requests?.find(x=>x.id===r.request_id)?.customer_id||lookup.trip_bookings?.find(x=>x.id===r.booking_id)?.customer_id);
 if(table==='ride_requests')ids=rows.map(r=>r.request_id);
 if(table==='trip_bookings')ids=rows.map(r=>r.booking_id);
 if(table==='trips')ids=rows.map(r=>r.trip_id);
 if(table==='drivers')ids=rows.map(r=>r.driver_id);
 if(table==='vehicles'){ids=rows.map(r=>key==='drivers'?r.id:r.vehicle_id);if(key==='drivers')column='driver_id';}
 ids=[...new Set(ids.filter(Boolean))];if(!ids.length)continue;
 const fields:Record<string,string>={profiles:'id,full_name',ride_requests:'id,reference,customer_id',trip_bookings:'id,reference,customer_id',trips:'id,reference,kind',drivers:'id,full_name',vehicles:'id,driver_id,registration'};
 const {data,error}=await client.from(table).select(fields[table]).in(column,ids as string[]);if(error)throw error;lookup[table]=(data||[]) as unknown as Record<string,unknown>[];
 }
 return rows.map(r=>({...r,customer_name:lookup.profiles?.find(x=>x.id===(r.customer_id||lookup.ride_requests?.find(x=>x.id===r.request_id)?.customer_id||lookup.trip_bookings?.find(x=>x.id===r.booking_id)?.customer_id))?.full_name,request_reference:lookup.ride_requests?.find(x=>x.id===r.request_id)?.reference,booking_reference:lookup.trip_bookings?.find(x=>x.id===r.booking_id)?.reference,trip_reference:lookup.trips?.find(x=>x.id===r.trip_id)?.reference,driver_name:lookup.drivers?.find(x=>x.id===r.driver_id)?.full_name,vehicle_name:lookup.vehicles?.find(x=>key==='drivers'?x.driver_id===r.id:x.id===r.vehicle_id)?.registration}));
}

async function CustomerHistory({id}:{id:string}){const{client}=await admin(['owner','operations','support']);const[{data:requests,error},{data:bookings,error:bookingError}]=await Promise.all([client.from('ride_requests').select('*').eq('customer_id',id).order('created_at',{ascending:false}).limit(100),client.from('trip_bookings').select('*').eq('customer_id',id).order('created_at',{ascending:false}).limit(100)]);if(error||bookingError)throw error||bookingError;return <section className="admin-form"><h2>Customer journey history</h2><p className="notice">Latest 100 requests and bookings for this customer. Each booking keeps its own quotation and status.</p><Table module="ride-requests" rows={requests||[]}/><h2 style={{marginTop:24}}>Booking history</h2><Table module="bookings" rows={bookings||[]}/></section>}
