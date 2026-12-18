'use client';
import {parseMoney,minorInput} from '@mahimaps/core/money.ts';
import {HomepageEditor} from './homepage-editor';
import {ContentDetails} from './content-details';
import {MediaField,RelationField} from './fields';
import { useState } from 'react';
import { modules, type Field } from '@mahimaps/core/modules.ts';
export async function manage(action: string, data: Record<string, unknown>, options: {
    module?: string;
    id?: string;
    idem?: string;
} = {}) { const r = await fetch('/api/manage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, data, module: options.module, id: options.id, idempotency_key: options.idem }) }); const result = await r.json(); if (!r.ok)
    throw new Error(result.error); return result; }
function SectionsEditor({ initial = [] }: {
    initial?: {
        heading?: string;
        text?: string;
        items?:string[];image_url?:string;image_alt?:string;
    }[];
}) { const [sections, setSections] = useState(initial); return <div className="full"><p>Structured sections</p><input name="body" type="hidden" value={JSON.stringify(sections)}/>{sections.map((section, i) => <div key={i} className="section-edit" draggable onDragStart={e=>e.dataTransfer.setData('text/plain',String(i))} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const from=Number(e.dataTransfer.getData('text/plain'));if(!Number.isInteger(from)||from<0||from>=sections.length)return;const next=[...sections];const [moved]=next.splice(from,1);next.splice(i,0,moved);setSections(next)}}><label>Heading<input value={section.heading || ''} onChange={e => setSections(sections.map((s, j) => j === i ? { ...s, heading: e.target.value } : s))}/></label><label>Text<textarea value={section.text || ''} onChange={e => setSections(sections.map((s, j) => j === i ? { ...s, text: e.target.value } : s))}/></label><MediaField name={'section_image_'+i} label="Section photograph" value={section.image_url||''} onPick={url=>setSections(sections.map((s,j)=>j===i?{...s,image_url:url}:s))}/><label>Photograph alternative text<input value={section.image_alt||''} onChange={e=>setSections(sections.map((s,j)=>j===i?{...s,image_alt:e.target.value}:s))}/></label><label>List items · one per line<textarea value={section.items?.join('\n')||''} onChange={e=>setSections(sections.map((s,j)=>j===i?{...s,items:e.target.value.split('\n').filter(Boolean)}:s))}/></label><button type="button" className="text-button" disabled={i===0} onClick={()=>{const next=[...sections];[next[i-1],next[i]]=[next[i],next[i-1]];setSections(next)}}>Move up</button><button type="button" className="text-button" disabled={i===sections.length-1} onClick={()=>{const next=[...sections];[next[i+1],next[i]]=[next[i],next[i+1]];setSections(next)}}>Move down</button><button className="text-button" type="button" onClick={() => setSections(sections.filter((_, j) => i !== j))}>Remove section</button></div>)}<button className="button secondary small" type="button" onClick={() => setSections([...sections, { heading: '', text: '' }])}>Add section</button></div>; }
export function Editor({ module, record }: {
    module: string;
    record?: Record<string, unknown>;
}) { const mod = modules[module], fields = mod.fields || []; const [message, setMessage] = useState(''), [busy, setBusy] = useState(false); const [idem] = useState(() => crypto.randomUUID()); async function submit(e: React.FormEvent<HTMLFormElement>) { e.preventDefault(); setMessage(''); setBusy(true); try {
    const values = new FormData(e.currentTarget);
    const data: Record<string, unknown> = {};
    for (const f of fields) {
        const value = values.get(f.name);
        data[f.name] = f.name.endsWith('_minor')?parseMoney(String(value||'0'),String(values.get('currency')||'LKR')):f.type === 'checkbox' ? value === 'on' : f.type === 'number' ? Number(value) : ['sections','details'].includes(f.type||'') ? JSON.parse(String(value || (f.type==='details'?'{}':'[]'))) : f.type === 'array' ? String(value || '').split(',').map(s => s.trim()).filter(Boolean) : value || (['date'].includes(f.type || '') ? null : '');
    }
    if(mod.kind)data.social_image_picker=values.get('social_image_picker')||'';
    const evidence=values.get('payment_evidence');if(module==='payments'&&evidence instanceof File&&evidence.size){const upload=new FormData();upload.set('bucket','payment-evidence');upload.set('file',evidence);const r=await fetch('/api/media',{method:'POST',body:upload});const p=await r.json();if(!r.ok)throw new Error(p.error);data.evidence_path=p.path;}
    await manage('save', data, { module, id: record?.id as string | undefined, idem });
    location.assign('/' + module);
}
catch (e) {
    setMessage(e instanceof Error ? e.message : 'Save failed');
}
finally {
    setBusy(false);
} } return <form className="admin-form" onSubmit={submit}><h2>{record ? mod.action==='send_quotation'?'Create a revised quotation':'Edit record' : mod.action === 'send_quotation' ? 'Create and send a personalized quotation' : mod.action ? 'Record transaction' : 'Create record'}</h2><div className="form-grid">{fields.map(f => f.type==='details'?<ContentDetails key={f.name} kind={mod.kind!} initial={record?.metadata as Record<string,unknown>|undefined}/>:f.type === 'sections' ? <SectionsEditor key={f.name} initial={record?.body as {
    heading?: string;
    text?: string;
}[] | undefined}/> : <FormField key={f.name} field={f} value={f.name === 'save_as_draft' ? undefined : record?.[f.name] ?? (f.name === 'seo_title' ? (record?.metadata as Record<string, unknown>)?.title : f.name === 'seo_description' ? (record?.metadata as Record<string, unknown>)?.description : undefined)}/>)}</div>{module==='payments'&&<label>Payment evidence (optional, private)<input name="payment_evidence" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"/></label>}<p role="alert" className="form-error">{message}</p><a className="button secondary" style={{marginRight:10}} href={'/'+module}>Cancel</a><button className="button" disabled={busy}>{busy ? 'Saving…' : mod.action === 'send_quotation' ? 'Send quotation' : mod.action ? 'Confirm record' : 'Save changes'}</button><p style={{ fontSize: '.8rem', marginTop: 15 }}>All changes are permission checked and recorded in the audit trail.</p></form>; }
function FormField({ field: f, value }: {
    field: Field;
    value: unknown;
}) {if(f.name==='evidence_path')return <input type="hidden" name={f.name} value={String(value||'')}/>; const relations:Record<string,string>={driver_id:'drivers',request_id:'requests',booking_id:'bookings',trip_id:'trips'};if(relations[f.name])return <RelationField kind={relations[f.name]} name={f.name} label={f.label.replace(' ID','')} value={String(value||'')}/>;if(f.name==='image_url')return <MediaField value={String(value||'')}/>;const defaultValue = f.name.endsWith('_minor')&&value!=null?minorInput(String(value)):value ?? f.default ?? ''; if (f.type === 'checkbox')
    return <label className="check"><input type="checkbox" name={f.name} defaultChecked={Boolean(value ?? f.default)}/>{f.label}</label>; const props = { name: f.name, required: f.required, defaultValue: Array.isArray(defaultValue) ? defaultValue.join(', ') : String(defaultValue) }; return <label className={f.type === 'textarea' ? 'full' : ''}>{f.name.endsWith('_minor')?f.name==='price_minor'?'Customer price':'Payment amount':f.label}{f.type === 'select' ? <select {...props}>{f.options?.map(o => <option key={o}>{o}</option>)}</select> : f.type === 'textarea' ? <textarea {...props}/> : <input type={f.type === 'array' ? 'text' : f.type || 'text'} min={f.type === 'number' ? 0 : undefined} step={f.name.endsWith('_minor')?'any':f.type === 'number' ? 1 : undefined} {...props}/>}</label>; }
export function RecordActions({ module, id, status }: {
    module: string;
    id: string;
    status?: string;
}) { const [message, setMessage] = useState(''), [busy, setBusy] = useState(false); async function act(action: string, data: Record<string, unknown> = {}) { setBusy(true); try {
    await manage(action, data, { id });
    location.reload();
}
catch (e) {
    setMessage(e instanceof Error ? e.message : 'Action failed');
}
finally {
    setBusy(false);
} } return <div className="admin-form"><h2>Actions</h2>{module==='delivery-logs'&&status==='failed'&&<button className="button secondary" disabled={busy} onClick={()=>{if(window.confirm('Retry this failed external notification? Check its delivery logs first.'))void act('retry_notification')}}>Retry delivery</button>}{module === 'ride-requests' && <><form onSubmit={e => { e.preventDefault(); const p = Object.fromEntries(new FormData(e.currentTarget)); void act('request_status', p); }}><div className="form-grid"><label>Next request status<select name="status"><option value="under_review">Under Review</option><option value="finding_driver">Finding Driver</option><option value="rejected">Rejected</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option></select></label><label>Reason / internal note<input name="reason" required maxLength={2000}/></label></div><button className="button secondary" disabled={busy}>Update request</button></form><form style={{ marginTop: 20 }} onSubmit={e => { e.preventDefault(); void act('note', Object.fromEntries(new FormData(e.currentTarget))); }}><label>Private note<textarea name="note" required maxLength={2000}/></label><button className="button secondary" disabled={busy}>Add note</button></form></>}{['shared-trips', 'private-trips'].includes(module) && <div className="record-actions">{!['confirmed', 'in_progress', 'completed', 'cancelled'].includes(status || '') && <button className="button" disabled={busy} onClick={() => act('confirm_trip')}>Confirm trip and bookings</button>}{status === 'confirmed' && <button className="button" onClick={() => act('progress_trip', { status: 'in_progress' })} disabled={busy}>Start trip</button>}{status === 'in_progress' && <button className="button" onClick={() => act('progress_trip', { status: 'completed' })} disabled={busy}>Complete trip</button>}</div>}{['shared-trips','private-trips'].includes(module)&&status==='confirmed'&&<form onSubmit={e=>{e.preventDefault();if(window.confirm('Withdraw the current confirmation for all remaining passengers and require revised quotations and explicit acceptance? Cancelled bookings stay cancelled.'))void act('reopen_trip',Object.fromEntries(new FormData(e.currentTarget)))}}><label>Reason for revised arrangements<textarea name="reason" required minLength={3}/></label><button className="button secondary" disabled={busy}>Reopen for customer approval</button></form>}{['shared-trips','private-trips'].includes(module)&&!['cancelled','completed'].includes(status||'')&&<form onSubmit={e=>{e.preventDefault();if(window.confirm('Cancel this whole trip and all remaining active bookings? Review refunds and notify the assigned driver separately.'))void act('cancel_trip',Object.fromEntries(new FormData(e.currentTarget)))}}><label>Whole-trip cancellation reason<textarea name="reason" required minLength={3}/></label><button className="button danger" disabled={busy}>Cancel entire trip</button></form>}
        {module==='quotations'&&status==='draft'&&<button className="button" disabled={busy} onClick={()=>act('publish_quote')}>Send this quotation</button>}{module === 'quotations' && ['sent', 'draft', 'accepted'].includes(status || '') && <form onSubmit={e => { e.preventDefault(); void act(status === 'accepted' ? 'revise_quote' : 'withdraw_quote', Object.fromEntries(new FormData(e.currentTarget))); }}><label>Reason for withdrawal / revision<textarea name="reason" required minLength={3}/></label><p>Accepted arrangements remain in quotation history. Unconfirmed revisions require a new quotation and explicit acceptance.</p><button className="button secondary" disabled={busy}>{status === 'accepted' ? 'Request a quotation revision' : 'Withdraw quotation'}</button></form>}{module === 'bookings' && ['confirmed', 'picked_up'].includes(status || '') && <button className="button secondary" disabled={busy} onClick={() => act('progress_booking', { status: status === 'confirmed' ? 'picked_up' : 'dropped_off' })}>{status === 'confirmed' ? 'Mark picked up' : 'Mark dropped off'}</button>}{module === 'bookings' && !['cancelled', 'completed'].includes(status || '') && <form onSubmit={e => { e.preventDefault(); void act('cancel_booking', Object.fromEntries(new FormData(e.currentTarget))); }}><label>Cancellation reason<textarea name="reason" required minLength={3}/></label><p>This cancels only this customer booking and flags the trip for review. Check refund obligations separately.</p><button className="button danger" disabled={busy}>Approve this booking cancellation</button></form>}<p role="status">{message}</p></div>; }
export function SettingsForm({ entries,section }: {
    section?:string;
    entries: Record<string, unknown>[];
}) { const [message, setMessage] = useState(''); const types: {
    key: string;
    title: string;
    fields: string[];
}[] = [{ key: 'driver_community', title: 'Driver WhatsApp Community', fields: ['url'] }, { key: 'homepage', title: 'Homepage hero', fields: ['title', 'description', 'image','intro_image', 'primary_label', 'secondary_label'] }, { key: 'contact', title: 'Contact information', fields: ['phone', 'email', 'address'] }, { key: 'social', title: 'Social links', fields: ['facebook', 'instagram'] },{key:'seo',title:'Homepage search and sharing metadata',fields:['title','description','og_image']},{key:'footer',title:'Footer introduction',fields:['description']}]; return <>{(!section||section==='hero')&&<HomepageEditor initial={(entries.find(e=>e.key==='homepage_sections')?.value as {sections?:unknown})?.sections}/>}<nav className="status-tabs" aria-label="Settings sections">{types.filter(t=>section!=='hero'||t.key==='homepage').map(t=><a key={t.key} href={'?section='+t.key}>{t.title}</a>)}</nav>{types.filter(t=>!section||section==='hero'&&t.key==='homepage'||t.key===section).map(t => { const value = (entries.find(e => e.key === t.key)?.value ?? {}) as Record<string, unknown>; return <form className="admin-form" key={t.key} onSubmit={async (e) => { e.preventDefault(); try {
    const p = Object.fromEntries(new FormData(e.currentTarget));
    const data: Record<string, unknown> = { ...p };
    if (t.key === 'driver_community')
        data.enabled = p.enabled === 'on';
    await manage('setting', { key: t.key, value: data });
    setMessage(t.title + ' updated');
}
catch (e) {
    setMessage(e instanceof Error ? e.message : 'Save failed');
} }}><h2>{t.title}</h2>{t.fields.map(f => ['image','intro_image','og_image'].includes(f)?<MediaField key={f} name={f} label={f.replaceAll('_',' ')} value={String(value[f]||'')}/>:<label key={f}>{f.replaceAll('_', ' ')}<input name={f} defaultValue={String(value[f] || '')}/></label>)}{t.key === 'driver_community' && <label className="check"><input name="enabled" type="checkbox" defaultChecked={Boolean(value.enabled)}/>Show community link on the public website</label>}<button className="button">Save settings</button></form>; })}<p role="status">{message}</p></>; }
export function AdminUsers() { const [message, setMessage] = useState(''); return <form className="admin-form" onSubmit={async (e) => { e.preventDefault(); try {
    const result = await manage('invite_admin', Object.fromEntries(new FormData(e.currentTarget)));
    setMessage(result.preview ? 'Sample invitation saved. No email was sent.' : 'Invitation sent. The invited administrator must enroll and verify TOTP before accessing operations.');
}
catch (e) {
    setMessage(e instanceof Error ? e.message : 'Invitation failed');
} }}><h2>Invite an administrator</h2><label>Email<input name="email" type="email" required/></label><label>Role<select name="role">{['operations', 'support', 'content', 'finance', 'owner'].map(r => <option key={r}>{r}</option>)}</select></label><button className="button">Send invitation</button><p role="status">{message}</p></form>; }
export function FinanceForm() { const [message, setMessage] = useState(''); return <form className="admin-form" onSubmit={async (e) => { e.preventDefault(); try {
    const p = Object.fromEntries(new FormData(e.currentTarget));
    await manage('finances', { currency: p.currency, driver_cost_minor:parseMoney(String(p.driver_cost_minor),String(p.currency)),other_cost_minor:parseMoney(String(p.other_cost_minor),String(p.currency)), commission_method: p.commission_method, commission_value:p.commission_method==='fixed'?parseMoney(String(p.commission_value),String(p.currency)):Number(p.commission_value) }, { id: String(p.trip_id) });
    location.reload();
}
catch (e) {
    setMessage(e instanceof Error ? e.message : 'Save failed');
} }}><h2>Set trip costs and pricing method</h2><div className="form-grid"><RelationField kind="trips" name="trip_id" label="Trip"/>{[['currency', 'Currency'], ['driver_cost_minor', 'Agreed driver charge'], ['other_cost_minor', 'Other direct expenses'], ['commission_value', 'Fixed commission amount or percentage']].map(([name, label]) => <label key={name}>{label}<input name={name} required type={['driver_cost_minor', 'other_cost_minor', 'commission_value'].includes(name) ? 'number' : 'text'} min="0" step="any" defaultValue={name === 'currency' ? 'LKR' : name.includes('minor') || name === 'commission_value' ? '0' : ''}/></label>)}<label>Pricing method<select name="commission_method"><option value="manual">Manually entered customer prices</option><option value="fixed">Fixed commission target</option><option value="percentage">Percentage commission target</option></select></label></div><p>Commission settings record your pricing target. Individual customer quotations determine actual revenue. Margins are calculated from accepted customer prices and trip costs.</p><button className="button">Save trip finances</button><p role="status">{message}</p></form>; }
export function AdminRole({ id, role, active }: {
    id: string;
    role: string;
    active: boolean;
}) { const [message, setMessage] = useState(''); return <form className="admin-form" onSubmit={async (e) => { e.preventDefault(); try {
    const p = new FormData(e.currentTarget);
    await manage('admin_role', { role: p.get('role'), active: p.get('active') === 'on' }, { id });
    location.reload();
}
catch (e) {
    setMessage(e instanceof Error ? e.message : 'Role update failed');
} }}><h2>Administrator permissions</h2><label>Role<select name="role" defaultValue={role}>{['owner', 'operations', 'support', 'content', 'finance'].map(r => <option key={r}>{r}</option>)}</select></label><label className="check"><input type="checkbox" name="active" defaultChecked={active}/>Access enabled</label><button className="button">Update permissions</button><p role="status">{message}</p></form>; }
export function RedirectEditor() { const [message, setMessage] = useState(''); return <form className="admin-form" onSubmit={async (e) => { e.preventDefault(); try {
    await manage('redirect', Object.fromEntries(new FormData(e.currentTarget)));
    setMessage('Permanent redirect saved. Test the legacy URL and its final canonical destination.');
}
catch (e) {
    setMessage(e instanceof Error ? e.message : 'Redirect save failed');
} }}><h2>Preserve a changed URL</h2><p>Use relative paths. Existing pages should keep their URLs whenever practical. Chains and loops are rejected.</p><div className="form-grid"><label>Old path<input name="source" placeholder="/old-page" required/></label><label>Canonical destination<input name="destination" placeholder="/new-page" required/></label></div><button className="button">Save permanent redirect</button><p role="status">{message}</p></form>; }
