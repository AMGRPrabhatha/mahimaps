'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, MessageSquareHeart, Star } from 'lucide-react';
import { useState, useSyncExternalStore, useTransition, type FormEvent } from 'react';
import { customerFeedbackSchema, guestFeedbackName, type CustomerFeedbackSnapshot, type FeedbackStatus } from '@mahimaps/core/feedback.ts';
import styles from './feedback.module.css';
import account from './account-section.module.css';

const statusText: Record<FeedbackStatus, { title: string; details: string }> = {
    pending: { title: 'Pending review', details: 'Your feedback is with our team. It is not visible on the website yet.' },
    approved: { title: 'Published', details: 'Your approved feedback is visible on the About page under your chosen public name.' },
    rejected: { title: 'Not approved', details: 'This feedback was not published. You can submit a fresh version for review.' },
    unpublished: { title: 'Unpublished', details: 'The team removed this feedback from the About page. You can submit new feedback.' },
    withdrawn: { title: 'Withdrawn', details: 'This feedback is no longer queued or visible on the website.' },
};
const ratings = [1, 2, 3, 4, 5] as const;
const subscribeToHydration = () => () => {};
const inBrowser = () => true;
const onServer = () => false;

export function AccountFeedback({ snapshot }: { snapshot: CustomerFeedbackSnapshot }) {
    const router = useRouter();
    const interactive = useSyncExternalStore(subscribeToHydration, inBrowser, onServer);
    const [refreshing, refresh] = useTransition();
    const [busy, setBusy] = useState(false);
    const [confirmWithdraw, setConfirmWithdraw] = useState(false);
    const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
    const [name, setName] = useState('');
    const [comment, setComment] = useState('');
    const [rating, setRating] = useState<number>(0);
    const [consent, setConsent] = useState(false);
    const current = snapshot.feedback;
    const active = current?.status === 'pending' || current?.status === 'approved';
    const disabled = !interactive || busy || refreshing;

    async function mutate(method: 'POST' | 'DELETE', payload: Record<string, unknown>) {
        if (disabled) return;
        setMessage(null);
        setBusy(true);
        try {
            const response = await fetch('/api/account/feedback', {
                method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
            });
            if (!response.ok) {
                const json: { error?: unknown } = await response.json().catch(() => ({}));
                throw new Error(typeof json.error === 'string' ? json.error : 'Feedback couldn’t be updated. Please try again.');
            }
            setMessage({ error: false, text: method === 'POST' ? 'Feedback sent for review. It will only appear after approval.' : 'Your feedback has been withdrawn.' });
            setConfirmWithdraw(false);
            if (method === 'POST') { setName(''); setComment(''); setRating(0); setConsent(false); }
            refresh(() => router.refresh());
        } catch (error) {
            setMessage({ error: true, text: error instanceof Error && error.message ? error.message : 'Feedback couldn’t be updated. Please try again.' });
        } finally { setBusy(false); }
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const parsed = customerFeedbackSchema.safeParse({ public_name: name, comment, rating, consent });
        if (!parsed.success) { setMessage({ error: true, text: parsed.error.issues[0].message }); return; }
        void mutate('POST', parsed.data);
    }

    return <div className={account.stack}>
        {message && <p className={message.error ? account.error : account.success} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
        {current && <section className={account.panel} aria-label="Feedback status">
            <div className={styles.accountHeading}>
                <h2>Your feedback</h2><span className={styles.badge} data-status={current.status}>{statusText[current.status].title}</span>
            </div>
            <p>{statusText[current.status].details}</p>
            <blockquote className={styles.accountQuote}>
                <span className={styles.rating} aria-label={current.rating + ' out of 5 stars'} role="img">
                    {ratings.map(value => <Star key={value} size={15} aria-hidden="true" fill={value <= current.rating ? 'currentColor' : 'none'} />)}
                </span>
                <p>{current.comment}</p><footer>{current.public_name}</footer>
            </blockquote>
            {current.status === 'approved' && <Link className={account.inlineLink} href="/about#traveller-feedback">See traveller feedback <ArrowRight size={15} aria-hidden="true" /></Link>}
            {active && !snapshot.deletion_pending && <div className={account.actions}>
                {!confirmWithdraw && <button type="button" className={account.secondary} disabled={disabled} onClick={() => refresh(() => router.refresh())}>Refresh status</button>}
                {confirmWithdraw ? <>
                    <p className={styles.confirmText}>Withdraw this feedback? If it is public, it will be removed from the About page.</p>
                    <button type="button" className={account.secondary} disabled={disabled} onClick={() => setConfirmWithdraw(false)}>Keep feedback</button>
                    <button type="button" className={account.primary} disabled={disabled} onClick={() => void mutate('DELETE', { revision: current.revision })}>{disabled ? 'Withdrawing…' : 'Confirm withdrawal'}</button>
                </> : <button type="button" className={account.secondary} disabled={disabled} onClick={() => setConfirmWithdraw(true)}>Withdraw feedback</button>}
            </div>}
        </section>}
        {!snapshot.ready && <section className={account.panel}>
            <h2>{snapshot.deletion_pending ? 'Account deletion review in progress' : 'Complete your profile first'}</h2>
            <p>{snapshot.deletion_pending ? 'You can’t submit new feedback while your account deletion request is being reviewed.' : 'Save your name and use a signed-in email or phone before leaving feedback.'}</p>
            {!snapshot.deletion_pending && <Link className={account.primary} href="/account/profile">Go to profile settings <ArrowRight size={15} aria-hidden="true" /></Link>}
        </section>}
        {snapshot.ready && !active && <section className={account.panel}>
            <div className={styles.accountHeading}><h2>{current ? 'Share new feedback' : 'How was your experience?'}</h2><MessageSquareHeart className={styles.accountIcon} size={22} aria-hidden="true" /></div>
            <p className={account.helper}>Tell us what worked well or what we could do better. Approved feedback may appear on our About page.</p>
            <form className={styles.fields} onSubmit={submit} aria-label="Leave feedback" data-interactive={interactive} aria-busy={busy || refreshing}>
                <fieldset className={styles.ratingField}>
                    <legend>Rating</legend>
                    <div className={styles.ratingChoices}>{ratings.map(value => <label key={value} data-selected={rating === value}>
                        <input type="radio" required disabled={disabled} name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} aria-label={value + (value === 1 ? ' star' : ' stars')} />
                        <span aria-hidden="true"><Star size={16} fill={rating === value ? 'currentColor' : 'none'} />{value}</span>
                    </label>)}</div>
                </fieldset>
                <label className={styles.field}>Public display name <span>(optional)</span>
                    <input name="public_name" disabled={disabled} value={name} onChange={event => setName(event.target.value)} maxLength={40} placeholder="First name or nickname" autoComplete="off" aria-describedby="public-feedback-name" />
                </label>
                <p id="public-feedback-name" className={styles.fieldHelp}>Shown as: <strong>{name.trim() || guestFeedbackName}</strong>. We don’t use your profile name or contact details.</p>
                <label className={styles.field}>Your feedback
                    <textarea name="comment" disabled={disabled} value={comment} onChange={event => setComment(event.target.value)} minLength={20} maxLength={700} required rows={5} aria-describedby="feedback-privacy" />
                </label>
                <p id="feedback-privacy" className={styles.fieldHelp}>20–700 characters. Please leave out contact details, addresses, booking references and other people’s personal information. <span aria-hidden="true">{comment.length}/700</span></p>
                <label className={styles.consent}><input type="checkbox" name="consent" disabled={disabled} checked={consent} onChange={event => setConsent(event.target.checked)} required />
                    <span>I agree that my chosen name, rating and feedback can appear publicly on the About page after MahiMaps reviews it.</span>
                </label>
                <div className={account.actions}>
                    <button type="submit" className={account.primary} disabled={disabled}>{busy || refreshing ? 'Sending…' : 'Submit for review'} <ArrowRight size={15} aria-hidden="true" /></button>
                    <Link className={account.inlineLink} href="/contact">Need private help? Contact us</Link>
                </div>
            </form>
        </section>}
    </div>;
}
