'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { analyticsEvent } from '@mahimaps/core/analytics.tsx';
import { Captcha } from '@mahimaps/core/auth-form.tsx';
import styles from './account-section.module.css';

type Feedback = { text: string; kind: 'error' | 'success' };
type Contact = { value: string; verified: boolean };
type Profile = {
    full_name: string; whatsapp: string | null; country: string | null; notification_method: string;
};

function FeedbackLine({ feedback }: { feedback: Feedback | null }) {
    if (!feedback) return null;
    return <p className={feedback.kind === 'error' ? styles.error : styles.success} role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.text}</p>;
}

async function change(path: string, method: string, payload: Record<string, unknown> | undefined, fallback: string) {
    const response = await fetch(path, {
        method,
        ...(payload === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
    }).catch(() => null);
    if (response?.ok) return;
    const data: { error?: unknown } | null = response ? await response.json().catch(() => null) : null;
    throw new Error(typeof data?.error === 'string' && data.error ? data.error : fallback);
}

function failed(error: unknown, fallback: string): Feedback {
    return { kind: 'error', text: error instanceof Error && error.message ? error.message : fallback };
}

export function QuoteActions({ id }: { id: string }) {
    const router = useRouter();
    const [busy, setBusy] = useState<'accept' | 'reject' | null>(null);
    const [submitted, setSubmitted] = useState(false);
    const [feedback, setFeedback] = useState<Feedback | null>(null);
    async function respond(accept: boolean) {
        if (busy || submitted) return;
        setBusy(accept ? 'accept' : 'reject');
        setFeedback(null);
        try {
            await change('/api/quotations', 'POST', { id, accept }, 'Couldn’t confirm your response. Check your connection and try again.');
            if (accept) { try { analyticsEvent('quotation_accepted'); } catch { /* Optional telemetry never blocks saving. */ } }
            setSubmitted(true);
            setFeedback({ kind: 'success', text: accept ? 'Quotation accepted. Your trip is not confirmed yet.' : 'Quotation rejected.' });
            router.refresh();
        } catch (error) {
            setFeedback(failed(error, 'Couldn’t update the quotation.'));
        } finally { setBusy(null); }
    }
    return (
        <div className={styles.subsection}>
            <p className={styles.helper}>Accepting a quotation doesn’t confirm your trip. MahiMaps will confirm it separately.</p>
            <div className={styles.actions}>
                <button type="button" className={styles.primary} disabled={!!busy || submitted} onClick={() => void respond(true)}>{busy === 'accept' ? 'Accepting…' : 'Accept quotation'}</button>
                <button type="button" className={styles.secondary} disabled={!!busy || submitted} onClick={() => void respond(false)}>{busy === 'reject' ? 'Rejecting…' : 'Reject quotation'}</button>
            </div>
            <FeedbackLine feedback={feedback} />
        </div>
    );
}

export function Cancellation({ id }: { id: string }) {
    const router = useRouter();
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [feedback, setFeedback] = useState<Feedback | null>(null);
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || submitted) return;
        const clean = reason.trim();
        if (clean.length < 3) {
            setFeedback({ kind: 'error', text: 'Enter a reason with at least three characters.' });
            return;
        }
        setFeedback(null);
        setBusy(true);
        try {
            await change('/api/bookings', 'POST', { id, reason: clean }, 'Couldn’t confirm your cancellation request. Refresh the booking before trying again.');
            setSubmitted(true);
            router.refresh();
        } catch (error) {
            setFeedback(failed(error, 'Couldn’t request cancellation.'));
        } finally { setBusy(false); }
    }
    if (submitted) return <div className={styles.review} role="status"><strong>Cancellation requested.</strong> Our team will review it.</div>;
    return (
        <details className={styles.disclosure}>
            <summary>Request cancellation</summary>
            <p className={styles.helper}>This sends a request for review. Your booking isn’t cancelled immediately.</p>
            <form className={styles.form} onSubmit={submit}>
                <label>Please tell us why<textarea required minLength={3} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} /></label>
                <div className={styles.actions}><button className={styles.secondary} disabled={busy}>{busy ? 'Sending…' : 'Send cancellation request'}</button></div>
                <FeedbackLine feedback={feedback} />
            </form>
        </details>
    );
}

export function ProfileForm({ profile, email, phone, mode, smsAvailable }: {
    profile: Profile; email: Contact | null; phone: Contact | null; mode: 'local' | 'live'; smsAvailable: boolean;
}) {
    const router = useRouter();
    const savedSms = profile.notification_method === 'sms';
    const [method, setMethod] = useState<'email' | 'sms'>(savedSms ? 'sms' : 'email');
    const [busy, setBusy] = useState(false);
    const [invalid, setInvalid] = useState<'name' | 'whatsapp' | null>(null);
    const [feedback, setFeedback] = useState<Feedback | null>(null);
    const local = mode === 'local';
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setFeedback(null);
        setInvalid(null);
        const form = new FormData(event.currentTarget);
        const full_name = String(form.get('full_name') ?? '').trim();
        const whatsapp = String(form.get('whatsapp') ?? '').trim();
        const country = String(form.get('country') ?? '').trim();
        if (!full_name) {
            setInvalid('name');
            setFeedback({ kind: 'error', text: 'Enter your full name.' });
            return;
        }
        if (whatsapp && !/^\+[1-9]\d{6,14}$/.test(whatsapp)) {
            setInvalid('whatsapp');
            setFeedback({ kind: 'error', text: 'Enter WhatsApp in international format, beginning with + and the country code.' });
            return;
        }
        setBusy(true);
        try {
            await change('/api/account', 'PATCH', { full_name, whatsapp, country, notification_method: method }, 'Your profile could not be saved. Check your connection and try again.');
            setFeedback({ kind: 'success', text: 'Your profile has been updated.' });
            router.refresh();
        } catch (error) {
            setFeedback(failed(error, 'Your profile could not be saved.'));
        } finally { setBusy(false); }
    }
    return (
        <section className={'form-card ' + styles.panel + ' ' + styles.profileCard}>
            <h2>Your details</h2>
            <p>Update the details MahiMaps uses to plan your journeys.</p>
            <dl className={styles.contacts}>
                {email && <div><dt>{local ? 'Test sign-in email' : 'Sign-in email'}</dt><dd>{email.value}<span>{local ? 'Local account' : email.verified ? 'Verified' : 'Not verified'}</span></dd></div>}
                {phone && <div><dt>{local ? 'Sample phone' : 'Account phone'}</dt><dd>{phone.value}<span>{local ? 'Not verified in this preview' : phone.verified ? 'Verified' : 'Not verified'}</span></dd></div>}
            </dl>
            <form className={styles.form} onSubmit={submit} aria-busy={busy}>
                <div className={styles.formGrid}>
                    <label>Full name<input name="full_name" required maxLength={150} autoComplete="name" defaultValue={profile.full_name} aria-invalid={invalid === 'name' || undefined} /></label>
                    <label>Country of residence (optional)<input name="country" maxLength={100} autoComplete="country-name" defaultValue={profile.country ?? ''} /></label>
                    <label>WhatsApp number (optional, international + format)<input name="whatsapp" type="tel" maxLength={16} autoComplete="tel" defaultValue={profile.whatsapp ?? ''} aria-invalid={invalid === 'whatsapp' || undefined} /></label>
                    <label>Preferred notifications<select name="notification_method" value={method} onChange={e => setMethod(e.target.value === 'sms' ? 'sms' : 'email')}>
                        <option value="email">Email</option>
                        {(smsAvailable || (savedSms && method === 'sms')) && <option value="sms">{smsAvailable ? 'SMS when available' : 'SMS (currently unavailable)'}</option>}
                    </select></label>
                </div>
                <p className={styles.helper}>{local ? 'This saves a test preference only. Local testing sends no email, SMS or WhatsApp messages.'
                    : smsAvailable ? 'SMS is optional. Your verified email and phone are managed separately.'
                    : 'Choose Email while SMS is unavailable. SMS also requires a verified phone number.'}</p>
                <div className={styles.actions}><button className={styles.primary} disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></div>
                <FeedbackLine feedback={feedback} />
            </form>
        </section>
    );
}

export function ProfilePrivacy({ deletionRequested }: { deletionRequested: boolean }) {
    const router = useRouter();
    const [pending, setPending] = useState(false);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState<Feedback | null>(null);
    async function requestReview() {
        if (busy || pending || deletionRequested) return;
        setBusy(true);
        setFeedback(null);
        try {
            await change('/api/account', 'DELETE', undefined, 'Couldn’t confirm your request. Refresh this page before trying again.');
            setPending(true);
            router.refresh();
        } catch (error) {
            setFeedback(failed(error, 'Couldn’t request account deletion review.'));
        } finally { setBusy(false); }
    }
    return (
        <section className={styles.panel}>
            <h2>Privacy and data</h2>
            <p>Download a copy of your account details, journey records and feedback.</p>
            <a className={styles.inlineLink} href="/api/account/export">Download my account data</a>
            {pending || deletionRequested ? <p className={styles.review} role="status"><strong>Deletion review requested.</strong> Your account won’t be deleted automatically.</p> : (
                <details className={styles.disclosure}>
                    <summary>Request account deletion</summary>
                    <p className={styles.helper}>This sends a request for review and removes any public feedback from the About page. MahiMaps may retain records it is required to keep.</p>
                    <div className={styles.actions}><button type="button" className={styles.secondary} disabled={busy} onClick={() => void requestReview()}>{busy ? 'Requesting review…' : 'Request deletion review'}</button></div>
                    <FeedbackLine feedback={feedback} />
                </details>
            )}
        </section>
    );
}

export function LinkContact({ availability }: { availability: 'local' | 'unconfigured' | 'ready' }) {
    const router = useRouter();
    const [method, setMethod] = useState<'email' | 'phone'>('email');
    const [value, setValue] = useState('');
    const [phoneChallenge, setPhoneChallenge] = useState('');
    const [token, setToken] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState<'send' | 'verify' | null>(null);
    const [cooldown, setCooldown] = useState(0);
    const [feedback, setFeedback] = useState<Feedback | null>(null);
    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [cooldown]);

    async function send(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || cooldown > 0 || !token) return;
        const target = value.trim();
        setBusy('send');
        setFeedback(null);
        try {
            await change('/api/account/link', 'POST', { method, value: target, captcha_token: token }, 'Couldn’t start contact verification. Try again.');
            setPhoneChallenge(method === 'phone' ? target : '');
            setCode('');
            setCooldown(60);
            setFeedback({ kind: 'success', text: method === 'phone' ? 'Enter the verification code sent to your new number.'
                : 'Check both email addresses for confirmation links. Keep this session open until the change is complete.' });
        } catch (error) {
            setFeedback(failed(error, 'Couldn’t start contact verification.'));
        } finally { setBusy(null); setToken(''); window.turnstile?.reset(); }
    }
    async function verify(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || !phoneChallenge || phoneChallenge !== value.trim()) return;
        setBusy('verify');
        setFeedback(null);
        try {
            await change('/api/account/link', 'PUT', { phone: phoneChallenge, code: code.trim() }, 'Couldn’t verify the new number. Try again.');
            setPhoneChallenge('');
            setCode('');
            setFeedback({ kind: 'success', text: 'Phone linked to this account.' });
            router.refresh();
        } catch (error) {
            setFeedback(failed(error, 'Couldn’t verify the new number.'));
        } finally { setBusy(null); }
    }

    if (availability !== 'ready') return <section className={styles.panel}>
        <h2>Link a verified contact</h2>
        <p className={styles.helper}>{availability === 'local'
            ? 'Email changes and phone linking need live verification. They’re not available in Local Testing Mode; you can still edit and save your profile above.'
            : 'Contact verification is awaiting configuration. Your current sign-in details are unchanged.'}</p>
    </section>;

    return <section className={styles.panel}>
        <h2>Link a verified contact</h2>
        <p>Add a phone or change your email without starting a separate account. Contact support if you already have two accounts.</p>
        <form className={styles.form} onSubmit={send} aria-busy={!!busy}>
            <div className={styles.formGrid}>
                <label>Contact type<select value={method} disabled={!!busy} onChange={e => {
                    setMethod(e.target.value === 'phone' ? 'phone' : 'email'); setPhoneChallenge(''); setCode(''); setValue(''); setFeedback(null);
                }}><option value="email">Email address</option><option value="phone">International phone</option></select></label>
                <label>{method === 'phone' ? 'Phone number including +country code' : 'New email address'}
                    <input type={method === 'phone' ? 'tel' : 'email'} required value={value} disabled={!!busy} pattern={method === 'phone' ? '[+][1-9][0-9]{6,14}' : undefined} onChange={e => {
                        setValue(e.target.value); setPhoneChallenge(''); setCode(''); setFeedback(null);
                    }} />
                </label>
            </div>
            <Captcha onToken={setToken} />
            <div className={styles.actions}><button className={styles.secondary} disabled={!!busy || cooldown > 0 || !token}>{busy === 'send' ? 'Sending…' : cooldown > 0 ? 'Resend in ' + cooldown + 's' : 'Send verification'}</button></div>
        </form>
        {phoneChallenge && method === 'phone' && <form className={styles.form} onSubmit={verify}>
            <label>Phone verification code<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} value={code} onChange={e => setCode(e.target.value)} /></label>
            <div className={styles.actions}><button className={styles.primary} disabled={!!busy}>{busy === 'verify' ? 'Verifying…' : 'Verify linked number'}</button></div>
        </form>}
        <FeedbackLine feedback={feedback} />
    </section>;
}
