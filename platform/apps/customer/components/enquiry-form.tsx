'use client';
import { analyticsEvent } from '@mahimaps/core/analytics.tsx';
import { useRef, useState } from 'react';
import { Captcha } from '@mahimaps/core/auth-form.tsx';
export function EnquiryForm({ category = 'general', subject = '' }: {
    category?: string;
    subject?: string;
}) { const [token, setToken] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
const previous = useRef<{ fingerprint: string; key: string } | null>(null);
async function submit(e: React.FormEvent<HTMLFormElement>) { e.preventDefault(); const form = e.currentTarget; setBusy(true); try {
    const values = Object.fromEntries(new FormData(form));
    const fingerprint = JSON.stringify(values);
    if (!previous.current || previous.current.fingerprint !== fingerprint) {
        previous.current = { fingerprint, key: crypto.randomUUID() };
    }
    const r = await fetch('/api/enquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...values, captcha: token, idempotency_key: previous.current.key }) });
    const p = await r.json();
    if (!r.ok)
        throw new Error(p.error);
    setMessage(`Thank you. Your enquiry ${p.reference} has been saved. Our team will be in touch.`);
    analyticsEvent(category === 'tour' ? 'tour_enquiry_saved' : 'contact_enquiry_saved');
    previous.current = null;
    form.reset();
}
catch (e) {
    setMessage(e instanceof Error ? e.message : 'Could not save your enquiry.');
}
finally {
    window.turnstile?.reset();
    setToken('');
    setBusy(false);
} } return <form onSubmit={submit} className="form-card"><h2>Let’s plan your journey.</h2><div className="form-grid"><label>Your name<input name="name" required maxLength={150} autoComplete="name"/></label><label>Email address<input name="email" type="email" required autoComplete="email"/></label><label>Phone / WhatsApp (optional)<input name="phone" type="tel" autoComplete="tel" maxLength={25}/></label><label>Enquiry category<select name="category" defaultValue={category}><option value="general">General enquiry</option><option value="tour">Tour package</option><option value="destination">Destination</option><option value="support">Booking support</option></select></label><label className="full">Subject<input name="subject" required defaultValue={subject} maxLength={200}/></label><label className="full">How can we help?<textarea name="message" maxLength={4000} required/></label><label className="honeypot" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off"/></label></div><Captcha onToken={setToken}/><p role="status">{message}</p><button className="button" disabled={!token || busy}>{busy ? 'Saving…' : 'Send enquiry'}</button><p style={{ fontSize: '.8rem', marginTop: 15 }}>We use these details to respond to your enquiry. <a href="/privacy-policy" className="text-link">Privacy policy</a></p></form>; }
