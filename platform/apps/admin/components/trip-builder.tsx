'use client';
import { useState } from 'react';
import { ArrowUp, ArrowDown, Plus, MapPin } from 'lucide-react';
import { manage } from './editor';
import { communityMessage, type RouteStop } from '@mahimaps/core/domain.ts';
export type RequestRecord = {
    id: string;
    reference: string;
    kind: string;
    pickup_town: string;
    destination_town: string;
    travel_date: string;
    pickup_time: string;
    flexible: boolean;
    earliest_time: string | null;
    latest_time: string | null;
    adults: number;
    children: number;
    small_luggage: number;
    large_luggage: number;
    child_seats: number;
};
type Resource = {
    id: string;
    full_name?: string;
    make_model?: string;
    registration?: string;
    passenger_capacity?: number;
};
type Stop = {
    request_id: string;
    kind: 'pickup' | 'dropoff';
    arrival_at: string;
};
type InitialTrip = {
    id: string;
    driver_id: string;
    vehicle_id: string;
    departure_at: string;
    arrival_at: string;
    internal_notes: string;
    request_ids: string[];
    stops: Stop[];
};
const localTime = (v: string) => new Date(new Date(v).getTime() + 19800000).toISOString().slice(0, 16);
export function TripBuilder({ requests, drivers, vehicles, privateMode = false, initial }: {
    requests: RequestRecord[];
    drivers: Resource[];
    vehicles: Resource[];
    privateMode?: boolean;
    initial?: InitialTrip;
}) {
    const [selected, setSelected] = useState<string[]>(initial?.request_ids || []), [stops, setStops] = useState<Stop[]>(initial?.stops.map(s => ({ ...s, arrival_at: localTime(s.arrival_at) })) || []), [date, setDate] = useState(''), [query, setQuery] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
    const available = new Set(requests.map(r => r.id));
    if (selected.some(id => !available.has(id)) || stops.some(stop => !available.has(stop.request_id)))
        return <p className="notice" role="alert">An assigned request could not be loaded. No route changes were made. Return to the trip details and reload before editing.</p>;
    function select(r: RequestRecord) { if (selected.includes(r.id)) {
        setSelected(selected.filter(id => id !== r.id));
        setStops(stops.filter(s => s.request_id !== r.id));
        return;
    } if (privateMode && selected.length) {
        setMessage('A private trip requires one independent customer request.');
        return;
    } setSelected([...selected, r.id]); setStops([...stops, { request_id: r.id, kind: 'pickup', arrival_at: `${r.travel_date}T${r.pickup_time.slice(0, 5)}` }, { request_id: r.id, kind: 'dropoff', arrival_at: '' }]); }
    function reorder(index: number, delta: number) { const next = [...stops], target = index + delta; if (target < 0 || target >= next.length)
        return; [next[index], next[target]] = [next[target], next[index]]; setStops(next); }
    async function submit(e: React.FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); try {
        const data = Object.fromEntries(new FormData(e.currentTarget));
        const toUTC = (s: string) => new Date(s + '+05:30').toISOString();
        const result = await manage('save_trip', { trip: { kind: privateMode ? 'private' : 'shared', driver_id: data.driver_id, vehicle_id: data.vehicle_id, departure_at: toUTC(String(data.departure_at)), arrival_at: toUTC(String(data.arrival_at)), internal_notes: data.internal_notes }, request_ids: selected, stops: stops.map((s, i) => ({ ...s, position: i, arrival_at: toUTC(s.arrival_at) })) }, { id: initial?.id });
        location.assign('/' + (privateMode ? 'private-trips' : 'shared-trips') + '?record=' + result.result);
    }
    catch (e) {
        setMessage(e instanceof Error ? e.message : 'Trip could not be saved');
    }
    finally {
        setBusy(false);
    } }
    function sanitized() { const list: RouteStop[] = stops.map(s => { const r = requests.find(r => r.id === s.request_id)!; return { requestId: r.id, kind: s.kind, town: s.kind === 'pickup' ? r.pickup_town : r.destination_town, passengers: r.adults + r.children, smallLuggage: r.small_luggage, largeLuggage: r.large_luggage, childSeats: r.child_seats }; }); return communityMessage(requests.find(r => r.id === selected[0])?.travel_date || date, list); }
    return <div className="trip-builder"><aside><div className="admin-form"><p className="eyebrow">MANUAL GROUPING</p><h2>Choose compatible requests</h2><label>Travel date<input type="date" value={date} onChange={e => setDate(e.target.value)}/></label><label>Pickup, destination or reference<input type="search" value={query} onChange={e => setQuery(e.target.value)}/></label><p style={{ fontSize: '.8rem' }}>Review every pickup window, luggage requirement and drop-off. Suggestions never assign drivers automatically.</p></div>{requests.filter(r => (!date || r.travel_date === date) && `${r.pickup_town} ${r.destination_town} ${r.reference}`.toLowerCase().includes(query.toLowerCase()) && (privateMode ? r.kind !== 'shared' : r.kind === 'shared')).map(r => <div className="request-option" key={r.id}><label><input type="checkbox" checked={selected.includes(r.id)} onChange={() => select(r)}/><span>{r.pickup_town} to {r.destination_town}<p>{r.reference} · {r.travel_date}<br />{r.adults + r.children} passengers · {r.small_luggage + r.large_luggage} bags · {r.child_seats} child seats<br />{r.flexible ? `${r.earliest_time} – ${r.latest_time}` : r.pickup_time} Sri Lanka time</p></span></label></div>)}</aside><form className="admin-form" onSubmit={submit}><h2>Build the journey <span className="badge">{selected.length} requests</span></h2><div className="form-grid"><label>Assign driver<select name="driver_id" defaultValue={initial?.driver_id || ''}><option value="">Select manually</option>{drivers.map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}</select></label><label>Assign vehicle<select name="vehicle_id" defaultValue={initial?.vehicle_id || ''}><option value="">Select manually</option>{vehicles.map(v => <option key={v.id} value={v.id}>{v.make_model} · {v.registration} · {v.passenger_capacity} seats</option>)}</select></label><label>Departure · Sri Lanka time<input name="departure_at" type="datetime-local" defaultValue={initial?.departure_at ? localTime(initial.departure_at) : ''} required/></label><label>Arrival · Sri Lanka time<input name="arrival_at" type="datetime-local" defaultValue={initial?.arrival_at ? localTime(initial.arrival_at) : ''} required/></label></div><h3 style={{ marginTop: 20 }}>Ordered pickup & drop-off stops</h3><p style={{ fontSize: '.8rem' }}>Set all stop times and move stops into route order. Every pickup must precede its drop-off. The database rechecks capacity on each segment before confirmation.</p>{stops.map((s, i) => { const r = requests.find(r => r.id === s.request_id)!; return <div className="stop" key={s.request_id + s.kind}><MapPin size={18}/><div style={{ flex: 1 }}><strong>{s.kind === 'pickup' ? r.pickup_town : r.destination_town}</strong><small>{s.kind} · {r.reference} · {r.adults + r.children} passengers</small><input type="datetime-local" aria-label={`${r.reference} ${s.kind} time`} required value={s.arrival_at} onChange={e => setStops(stops.map((stop, j) => j === i ? { ...stop, arrival_at: e.target.value } : stop))}/></div><div className="stop-controls"><button type="button" onClick={() => reorder(i, -1)} disabled={i === 0} aria-label="Move stop earlier"><ArrowUp size={14}/></button><button type="button" onClick={() => reorder(i, 1)} disabled={i === stops.length - 1} aria-label="Move stop later"><ArrowDown size={14}/></button></div></div>; })}{!stops.length && <div className="empty"><Plus size={20}/> Choose requests to add their pickup and drop-off stops.</div>}<label>Internal planning notes<textarea name="internal_notes" defaultValue={initial?.internal_notes} maxLength={2000}/></label><p role="alert" className="form-error">{message}</p><button className="button" disabled={busy || !selected.length}>{busy ? 'Saving…' : 'Save planning trip'}</button>{selected.length > 0 && <details style={{ marginTop: 25 }}><summary>Sanitized WhatsApp community message</summary><pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '.85rem' }}>{sanitized()}</pre><button type="button" className="button secondary" onClick={async () => { try {
        await navigator.clipboard.writeText(sanitized());
        setMessage('Community message copied. Review it before manually sharing.');
    }
    catch {
        setMessage('Copy unavailable. Select the text and copy it manually.');
    } }}>Copy message</button></details>}</form></div>;
}
