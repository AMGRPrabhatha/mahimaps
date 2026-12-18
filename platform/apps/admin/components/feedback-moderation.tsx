'use client';

import { useEffect, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { feedbackPageSize, type FeedbackFilter, type FeedbackQueueData, type FeedbackQueueRow } from './admin-navigation';
import { manage } from './editor';

const filters: [FeedbackFilter, string][] = [
    ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'],
    ['unpublished', 'Unpublished'], ['withdrawn', 'Withdrawn'], ['all', 'All'],
];
type Decision = 'approve' | 'reject' | 'unpublish';
const decisionCopy: Record<Decision, { label: string; confirm: string; consequence: string; success: string }> = {
    approve: { label: 'Approve', confirm: 'Approve and publish', consequence: 'This comment, rating and display name will appear on About Us exactly as shown. Do not publish names of other people, contact details, addresses or booking references.', success: 'Feedback approved and published on About Us.' },
    reject: { label: 'Reject', confirm: 'Reject feedback', consequence: 'The feedback will stay private. The customer will see that it was not published.', success: 'Feedback rejected. Nothing was published.' },
    unpublish: { label: 'Unpublish', confirm: 'Unpublish feedback', consequence: 'This removes the feedback from About Us. The customer will see that it is no longer published.', success: 'Feedback unpublished and removed from About Us.' },
};
const flashKey = 'mahimaps.admin.feedback-decision';
const queueHref = (status: FeedbackFilter, page = 1) => '/customer-feedback?' + new URLSearchParams({ status, page: String(page) });
const displayDate = (date: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo' }).format(new Date(date));

function ModerationCard({ row }: { row: FeedbackQueueRow }) {
    const [decision, setDecision] = useState<Decision | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const confirmation = useRef<HTMLDivElement>(null);
    const selectedButton = useRef<HTMLButtonElement>(null);
    useEffect(() => { if (decision) confirmation.current?.focus(); }, [decision]);

    async function commit() {
        if (!decision || busy) return;
        setBusy(true);
        setError('');
        try {
            await manage('moderate_feedback', { decision, revision: row.revision }, { id: row.id });
            try { sessionStorage.setItem(flashKey, decision); } catch { /* Success can still reload the queue. */ }
            location.reload();
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Could not update this feedback.');
            setBusy(false);
        }
    }

    const actions: Decision[] = row.status === 'pending' ? ['approve', 'reject'] : row.status === 'approved' ? ['unpublish'] : [];
    return <article className="feedback-admin-card">
        <header className="feedback-admin-card-head">
            <div>
                <h3>{row.public_name}</h3>
                <p>Submitted <time dateTime={row.submitted_at}>{displayDate(row.submitted_at)}</time></p>
            </div>
            <span className="feedback-admin-badge" data-status={row.status}>{row.status}</span>
        </header>
        <div className="feedback-admin-rating">
            <span aria-hidden="true">{Array.from({ length: 5 }, (_, index) =>
                <Star key={index} size={15} fill={index < row.rating ? 'currentColor' : 'none'}/>)}</span>
            <span>{row.rating} out of 5</span>
        </div>
        <blockquote>{row.comment}</blockquote>
        {actions.length > 0 && <div className="feedback-admin-actions">
            {actions.map((action) => <button type="button" className={action === 'approve' ? 'button' : 'button secondary'}
                disabled={busy || decision !== null} key={action} onClick={(event) => {
                    selectedButton.current = event.currentTarget;
                    setError('');
                    setDecision(action);
                }}>{decisionCopy[action].label}</button>)}
        </div>}
        {decision && <div className="feedback-admin-confirm" ref={confirmation} tabIndex={-1} aria-label={decisionCopy[decision].confirm} role="group">
            <p>{decisionCopy[decision].consequence}</p>
            <div className="feedback-admin-actions">
                <button type="button" className="button secondary" disabled={busy} onClick={() => {
                    setDecision(null);
                    requestAnimationFrame(() => selectedButton.current?.focus());
                }}>Cancel</button>
                <button type="button" className="button" disabled={busy} onClick={() => void commit()}>
                    {busy ? 'Saving…' : decisionCopy[decision].confirm}
                </button>
            </div>
            {error && <p role="alert" className="form-error">{error} <a className="text-link" href={location.href}>Refresh this list</a>.</p>}
        </div>}
    </article>;
}

export function FeedbackModeration({ queue, status, page, loading = false }: {
    queue: FeedbackQueueData | null;
    status: FeedbackFilter;
    page: number;
    loading?: boolean;
}) {
    const [flash, setFlash] = useState('');
    useEffect(() => {
        try {
            const decision = sessionStorage.getItem(flashKey);
            sessionStorage.removeItem(flashKey);
            if (decision && Object.hasOwn(decisionCopy, decision)) setFlash(decisionCopy[decision as Decision].success);
        } catch { /* The queue is usable even with storage disabled. */ }
    }, []);
    const totalPages = Math.max(1, Math.ceil((queue?.count ?? 0) / feedbackPageSize));
    return <section className="feedback-admin-queue" aria-labelledby="feedback-queue-title">
        <div className="feedback-admin-intro">
            <h2 id="feedback-queue-title">Feedback moderation</h2>
            <p>Customers choose a display name and consent before submitting. Nothing appears on About Us until you approve it.</p>
        </div>
        <nav className="status-tabs feedback-admin-filters" aria-label="Filter feedback by status">
            {filters.map(([value, label]) => <a key={value} href={queueHref(value)} aria-current={value === status ? 'page' : undefined}>{label}</a>)}
        </nav>
        {flash && <p role="status" className="notice">{flash}</p>}
        {loading ? <div className="empty" role="status">Loading customer feedback…</div> :
            !queue ? <div className="empty" role="alert">Could not load customer feedback. <a className="text-link" href={queueHref(status, page)}>Try again</a>.</div> :
            <>
                <p className="feedback-admin-count">{queue.count} {queue.count === 1 ? 'submission' : 'submissions'}</p>
                {queue.rows.length ?
                    <div className="feedback-admin-list">{queue.rows.map(row => <ModerationCard key={row.id + ':' + row.revision} row={row}/>)}</div> :
                    <div className="empty">{page > 1 ? 'No feedback on this page.' : status === 'pending' ? 'No feedback is waiting for review.' : 'No feedback matches this filter.'}</div>}
                {(page > 1 || totalPages > 1) && <nav className="pagination" aria-label="Feedback pages">
                    {page > 1 ? <a href={queueHref(status, page - 1)}>Previous page</a> : <span/>}
                    <span>Page {page}{page <= totalPages ? ' of ' + totalPages : ''}</span>
                    {page < totalPages && <a href={queueHref(status, page + 1)}>Next page</a>}
                </nav>}
            </>}
    </section>;
}
