'use client';
import {useEffect,useRef,useState} from 'react';import {ArrowUpRight,MapPin,CalendarDays,UsersRound} from 'lucide-react';import {GlassInput,GlassSelect,GlassContainer} from './glass';import {colomboDate} from '@mahimaps/core/validation.ts';
import {saveRequestDraft} from './request-draft';

function HomeTravelDate() {
    const wrapper = useRef<HTMLSpanElement>(null);
    const [hasValue, setHasValue] = useState(false);
    const update = (event: React.FormEvent<HTMLInputElement>) => setHasValue(Boolean(event.currentTarget.value));
    useEffect(() => {
        // A return from browser history can restore the native field without a change event.
        const sync = () => setHasValue(Boolean(wrapper.current?.querySelector('input')?.value));
        sync();
        window.addEventListener('pageshow', sync);
        return () => window.removeEventListener('pageshow', sync);
    }, []);

    return <span className="quick-date-field" data-empty={hasValue ? undefined : ''} ref={wrapper}>
        <GlassInput name="date" type="date" min={colomboDate()} required onInput={update} onChange={update}/>
        <span className="quick-date-placeholder" aria-hidden="true">Select date</span>
        <CalendarDays className="quick-date-indicator" size={15} aria-hidden="true"/>
    </span>;
}
export function QuickRequest({compact=false}:{compact?:boolean}={}){const[message,setMessage]=useState('');function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();try{const f=new FormData(e.currentTarget);saveRequestDraft(sessionStorage,'shared',{kind:'shared',pickup_town:String(f.get('pickup')),destination_town:String(f.get('destination')),pickup_address:'',dropoff_address:'',travel_date:String(f.get('date')),pickup_time:'08:00',flexible:false,earliest_time:'07:00',latest_time:'10:00',adults:Number(f.get('passengers')),children:0,small_luggage:1,large_luggage:0,child_seats:0,accessibility:'',notes:'',shared_consent:false,terms:false,terms_version:'2026-12-v1'},true);location.assign('/shared-taxi#request')}catch{setMessage('Your browser could not preserve this draft. Open Shared Taxi to enter your journey.')}}
const form=<form id={compact ? "home-quick-request" : undefined} tabIndex={compact ? -1 : undefined} aria-label="Quick journey request" onSubmit={submit}><label><span><MapPin size={15}/>From</span><GlassInput name="pickup" required placeholder="Pickup town" autoComplete="off" maxLength={150}/></label><label><span><MapPin size={15}/>To</span><GlassInput name="destination" required placeholder="Your destination" autoComplete="off" maxLength={150}/></label><label><span><CalendarDays size={15}/>Travel date</span>{compact ? <HomeTravelDate/> : <GlassInput name="date" type="date" min={colomboDate()} required/>}</label><label><span><UsersRound size={15}/>Travellers</span><GlassSelect name="passengers" defaultValue="1">{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n} {n===1?'adult':'adults'}</option>)}</GlassSelect></label><button className="button" type="submit">Request a ride{!compact && <ArrowUpRight size={17} aria-hidden="true"/>}</button></form>;
return <div className={compact?'quick-request-wrap quick-request-overlay':'container quick-request-wrap'}><GlassContainer className="quick-request">{!compact&&<div className="quick-heading"><span className="eyebrow">LET’S GET YOU THERE</span><h2>A journey that fits your plans.</h2><p>Tell us the route. Our local team arranges the rest.</p></div>}{compact ? <div className="quick-request-form-slot">{form}</div> : form}<p className="quick-disclaimer">A personal request, not an availability search. You’ll review all details before submitting.</p>{message&&<p role="alert">{message} <a href="/shared-taxi#request">Open the full form</a></p>}</GlassContainer></div>}
