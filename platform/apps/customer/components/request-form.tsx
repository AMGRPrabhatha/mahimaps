'use client';
import { useEffect, useState, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { rideSchema, towns, colomboDate } from '@mahimaps/core/validation.ts';
import { browserDB } from '@mahimaps/core/browser.ts';
import { customerProfileSetupPath, customerSignInPath, hasCustomerFullName } from '@mahimaps/core/customer-onboarding.ts';
import { analyticsEvent } from '@mahimaps/core/analytics.tsx';
import { Button } from './ui/button';
import { clearRequestDraft, readRequestDraft, saveRequestDraft } from './request-draft';
const initial = { kind: 'shared' as const, pickup_town: '', pickup_address: '', destination_town: '', dropoff_address: '', travel_date: '', pickup_time: '08:00', flexible: false, earliest_time: '07:00', latest_time: '10:00', adults: 1, children: 0, small_luggage: 1, large_luggage: 0, child_seats: 0, accessibility: '', notes: '', shared_consent: false, terms_version: '2026-12-v1' as const };
export function RequestForm({ kind = 'shared' }: {
    kind?: 'shared' | 'private';
}) {
    const { register, control, handleSubmit, reset, getValues, formState: { errors, isSubmitting } } = useForm<z.input<typeof rideSchema>, unknown, z.output<typeof rideSchema>>({ resolver: zodResolver(rideSchema), defaultValues: { ...initial, kind } });
    const [message, setMessage] = useState(''), [success, setSuccess] = useState(''), [saved, setSaved] = useState(false);
    const [needsName, setNeedsName] = useState(false);
    const started = useRef(false);
    const [locations, setLocations] = useState<{
        label: string;
        attribution?: string;
    }[]>([]);
    const pickupTown = useWatch({ control, name: 'pickup_town' }), destinationTown = useWatch({ control, name: 'destination_town' });
    const flexible = useWatch({ control, name: 'flexible' }), requestKind = useWatch({ control, name: 'kind' });
    useEffect(() => {
        let current = true;
        try {
            const draft = readRequestDraft(sessionStorage, kind);
            if (draft) {
                reset(draft.values);
                setSaved(true);
            }
            if (draft || location.hash === '#request') {
                void (async () => {
                    const db = browserDB();
                    const { data } = await db.auth.getUser();
                    if (!current || !data.user) return;
                    const { data: profile, error } = await db.from('profiles').select('full_name').eq('id', data.user.id).maybeSingle();
                    if (current && !error && profile) setNeedsName(!hasCustomerFullName(profile.full_name));
                })().catch(() => { /* Submission checks again without discarding the draft. */ });
            }
        } catch { /* The form remains visible if this browser blocks tab storage. */ }
        return () => { current = false; };
    }, [kind, reset]);
    useEffect(() => { const queries = [pickupTown, destinationTown].filter((q): q is string => typeof q === 'string' && q.length >= 2); const controller = new AbortController(); const timer = setTimeout(async () => { try {
        const results = await Promise.all(queries.map(async (q) => { const r = await fetch('/api/locations?q=' + encodeURIComponent(q), { signal: controller.signal }); if (!r.ok)
            return []; return (await r.json()).suggestions as {
            label: string;
            attribution?: string;
        }[]; }));
        setLocations(results.flat());
    }
    catch { /* Manual town entry stays available when provider suggestions fail. */ } }, 350); return () => { clearTimeout(timer); controller.abort(); }; }, [pickupTown, destinationTown]);
    const bookingReturn = () => location.pathname + location.search + '#request';

    function addBookingName() {
        try {
            saveRequestDraft(sessionStorage, kind, getValues());
            location.assign(customerProfileSetupPath(bookingReturn()));
        } catch {
            setMessage('This tab couldn’t save your journey draft. Enable tab storage before continuing.');
        }
    }

    async function submit(values: z.output<typeof rideSchema>) { setMessage(''); setSuccess(''); try {
        const draft = saveRequestDraft(sessionStorage, kind, getValues());
        const db = browserDB();
        const { data, error } = await db.auth.getUser();
        if (error || !data.user) {
            location.assign(customerSignInPath(bookingReturn()));
            return;
        }
        const { data: profile, error: profileError } = await db.from('profiles').select('full_name').eq('id', data.user.id).maybeSingle();
        if (profileError || !profile) {
            setSaved(true);
            throw new Error('We couldn’t load your profile. Your journey draft is saved; please try again.');
        }
        if (!hasCustomerFullName(profile.full_name)) {
            location.assign(customerProfileSetupPath(bookingReturn()));
            return;
        }
        setNeedsName(false);
        const r = await fetch('/api/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...values, idempotency_key: draft.idempotency_key }) });
        const p = await r.json();
        if (!r.ok)
            throw new Error(p.error);
        clearRequestDraft(sessionStorage, kind);
        analyticsEvent('ride_request_saved');
        setSuccess(p.request.reference);
        reset({ ...initial, kind });
        setSaved(false);
    }
    catch (e) {
        setMessage(e instanceof Error ? e.message : 'Could not save your request. Please try again.');
    } }
    const field = (name: keyof z.input<typeof rideSchema>, label: string, type = 'text', props: Record<string, unknown> = {}) => <label key={name}>{label}<input type={type} {...register(name)} {...props}/>{errors[name] && <span className="form-error">{String(errors[name]?.message)}</span>}</label>;
    return <section id="request" className="form-card"><p className="eyebrow">LET’S PLAN YOUR JOURNEY</p><h2>{kind === 'shared' ? 'Request a Shared Taxi' : 'Request a transfer'}</h2><p>Share your plans. Our team will check suitable arrangements and send your personal quotation.</p>{saved && <p className="notice">Your journey details were restored. Review them before submitting.</p>}{needsName && !success && <div className="notice"><p>Add your name before sending this request.</p><button className="button secondary" type="button" onClick={addBookingName}>Add your full name</button></div>}{success ? <div className="notice" role="status"><h3>Request received · {success}</h3><p>Your ride request has been received. Our team will arrange a suitable taxi and contact you with a personalized quotation.</p><a className="button" href="/account/requests">View my requests</a></div> : <form onFocusCapture={() => { if (!started.current) {
        started.current = true;
        analyticsEvent('shared_taxi_form_started');
    } }} onSubmit={handleSubmit(submit)} noValidate><datalist id="towns">{[...new Set([...towns, ...locations.map(l => l.label)])].map(t => <option key={t} value={t}/>)}</datalist>{locations.some(l => l.attribution) && <p style={{ fontSize: '.75rem' }}>{[...new Set(locations.map(l => l.attribution).filter(Boolean))].join(' · ')}</p>}<div className="form-grid"><label className="full">Journey preference<select {...register('kind')}><option value="shared">Shared taxi — other passengers may join</option><option value="private">Private — exclusive vehicle</option><option value="airport">Airport transfer</option><option value="return">Return taxi arrangement</option><option value="hotel">Hotel transfer</option><option value="intercity">Intercity transfer</option><option value="custom">Custom arrangement</option></select></label>{field('pickup_town', 'Pickup town or city', 'text', { list: 'towns', autoComplete: 'off', placeholder: 'e.g. Unawatuna' })}{field('destination_town', 'Destination town or city', 'text', { list: 'towns', autoComplete: 'off', placeholder: 'e.g. Udawalawe' })}{field('pickup_address', 'Pickup address / hotel name', 'text', { autoComplete: 'off' })}{field('dropoff_address', 'Exact drop-off address', 'text', { autoComplete: 'off' })}{field('travel_date', 'Travel date', 'date', { min: colomboDate() })}{field('pickup_time', 'Preferred pickup time · Sri Lanka time', 'time')}<label className="check full"><input type="checkbox" {...register('flexible')}/> My pickup time is flexible</label>{flexible && <>{field('earliest_time', 'Earliest acceptable pickup', 'time')}{field('latest_time', 'Latest acceptable pickup', 'time')}</>}{field('adults', 'Adults', 'number', { min: 1, max: 60 })}{field('children', 'Children', 'number', { min: 0, max: 60 })}{field('small_luggage', 'Small luggage', 'number', { min: 0, max: 60 })}{field('large_luggage', 'Large luggage', 'number', { min: 0, max: 60 })}{field('child_seats', 'Child seats required', 'number', { min: 0, max: 20 })}<div className="notice">Travelling with children? Tell us their ages and seat requirements in the notes.</div><label className="full">Accessibility or special requirements<textarea {...register('accessibility')}/></label><label className="full">Additional notes<textarea {...register('notes')}/></label>{requestKind === 'shared' && <label className="check full"><input type="checkbox" {...register('shared_consent')}/><span>I agree to shared transportation with other passengers and possible additional pickup and drop-off stops.{errors.shared_consent && <span className="form-error">{errors.shared_consent.message}</span>}</span></label>}<label className="check full"><input type="checkbox" {...register('terms')}/><span>I accept the <a className="text-link" href="/terms-and-conditions" target="_blank">booking terms</a>, <a className="text-link" href="/shared-travel-terms" target="_blank">shared travel terms</a> and <a className="text-link" href="/privacy-policy" target="_blank">privacy policy</a>.{errors.terms && <span className="form-error">{errors.terms.message}</span>}</span></label></div><p className="notice">This is a request, not a confirmed booking. Availability and price are confirmed personally by our team. You’ll sign in before submitting. Your draft stays in this tab for up to two hours; exact addresses never enter the URL.</p><p role="alert" className="form-error">{message}</p><Button disabled={isSubmitting}>{isSubmitting ? 'Saving your request…' : requestKind === 'shared' ? 'Request a Shared Taxi' : 'Request a private transfer'}</Button><p style={{ fontSize: '.8rem', marginTop: 12, color: 'var(--muted)' }}>No instant prices. No automatic driver assignment.</p></form>}</section>;
}
