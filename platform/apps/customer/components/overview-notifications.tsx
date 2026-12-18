'use client';

import { Bell, Check, ChevronLeft, ChevronRight, Inbox, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { browserDB } from '@mahimaps/core/browser.ts';
import { displayTime, safeReturn } from '@mahimaps/core/domain.ts';
import styles from './account-overview.module.css';

type Notice = { id: string; title: string; href: string; created_at: string };
type Feed = { notifications: Notice[]; reads: { notification_id: string }[]; unread_count: number; has_more: boolean };
type PageSnapshot = { page: number; feed: Feed };
type LoadState = 'loading' | 'ready' | 'error';

function isFeed(value: unknown): value is Feed {
    if (!value || typeof value !== 'object') return false;
    const feed = value as Partial<Feed>;
    return Array.isArray(feed.notifications) && feed.notifications.every(item => item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.href === 'string' && typeof item.created_at === 'string')
        && Array.isArray(feed.reads) && feed.reads.every(item => item && typeof item.notification_id === 'string')
        && typeof feed.unread_count === 'number' && Number.isSafeInteger(feed.unread_count) && feed.unread_count >= 0 && typeof feed.has_more === 'boolean';
}

export function OverviewNotifications({ heading = "Notifications" }: { heading?: string } = {}) {
    const [page, setPage] = useState(1);
    const [snapshot, setSnapshot] = useState<PageSnapshot | null>(null);
    const [loadState, setLoadState] = useState<LoadState>('loading');
    const [pending, setPending] = useState<string | null>(null);
    const [actionError, setActionError] = useState(false);
    const [status, setStatus] = useState('');
    const activeFetch = useRef<AbortController | null>(null);
    const activeMark = useRef<AbortController | null>(null);

    const refresh = useCallback(async (force = false) => {
        if (activeFetch.current && !force) return false;
        activeFetch.current?.abort();
        const request = new AbortController();
        activeFetch.current = request;
        let timedOut = false;
        const timeout = window.setTimeout(() => { timedOut = true; request.abort(); }, 12_000);
        try {
            const response = await fetch('/api/notifications?page=' + page, { cache: 'no-store', signal: request.signal });
            if (!response.ok) throw new Error('Notification request failed');
            const feed: unknown = await response.json();
            if (!isFeed(feed)) throw new Error('Unexpected notification response');
            if (activeFetch.current !== request || request.signal.aborted) return false;
            setSnapshot({ page, feed });
            setLoadState('ready');
            return true;
        } catch {
            if (activeFetch.current === request && (!request.signal.aborted || timedOut)) setLoadState('error');
            return false;
        } finally {
            window.clearTimeout(timeout);
            if (activeFetch.current === request) activeFetch.current = null;
        }
    }, [page]);

    useEffect(() => {
        void refresh();
        const update = () => {
            if (document.visibilityState === 'visible' && !activeMark.current) void refresh();
        };
        const poll = window.setInterval(update, 30_000);
        let unsubscribe = () => {};
        try {
            const db = browserDB();
            const channel = db.channel('account-overview-notices')
                .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, update)
                .subscribe((state: string) => { if (state === 'SUBSCRIBED') update(); });
            unsubscribe = () => { void db.removeChannel(channel).catch(() => {}); };
        } catch { /* Local preview and reconnects still use polling. */ }
        return () => {
            window.clearInterval(poll);
            activeFetch.current?.abort();
            activeFetch.current = null;
            unsubscribe();
        };
    }, [refresh]);

    useEffect(() => () => {
        activeMark.current?.abort();
        activeMark.current = null;
    }, []);

    async function mark(id?: string) {
        if (activeMark.current) return;
        const request = new AbortController();
        activeMark.current = request;
        setPending(id ?? 'all');
        setActionError(false);
        setStatus('');
        let timedOut = false;
        const timeout = window.setTimeout(() => { timedOut = true; request.abort(); }, 12_000);
        try {
            const response = await fetch('/api/notifications', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(id ? { id } : {}),
                signal: request.signal,
            });
            if (!response.ok) throw new Error('Notification update failed');
            window.clearTimeout(timeout);
            const refreshed = await refresh(true);
            if (refreshed && activeMark.current === request && !request.signal.aborted) {
                setStatus(id ? 'Notification marked as read.' : 'All notifications marked as read.');
            }
        } catch {
            if (activeMark.current === request && (!request.signal.aborted || timedOut)) setActionError(true);
        } finally {
            window.clearTimeout(timeout);
            if (activeMark.current === request) {
                activeMark.current = null;
                setPending(null);
            }
        }
    }

    function changePage(next: number) {
        setLoadState('loading');
        setActionError(false);
        setStatus('');
        setPage(next);
    }
    function retry() {
        setLoadState('loading');
        void refresh(true);
    }

    const current = snapshot?.page === page ? snapshot.feed : null;
    const read = new Set(current?.reads.map(item => item.notification_id));
    const isLoading = loadState === 'loading';
    const controlsBusy = isLoading || pending !== null;
    const showPagination = page > 1 || current?.has_more;

    return (
        <section className={styles.notifications} aria-labelledby="overview-notifications-title">
            <div className={styles.inboxHeader}>
                <div className={styles.inboxHeading}>
                    <span className={styles.inboxIcon}><Bell size={19} aria-hidden="true" /></span>
                    <div>
                        <h2 id="overview-notifications-title">{heading}</h2>
                        <p>Updates about your ride requests, quotes and bookings.</p>
                    </div>
                </div>
                {(current || pending === 'all') && (
                    <div className={styles.inboxActions}>
                        {current && <span className={styles.unread}>{current.unread_count} unread</span>}
                        {(current?.unread_count || pending === 'all') ? (
                            <button type="button" className={styles.textAction} disabled={controlsBusy} onClick={() => void mark()}>
                                {pending === 'all' ? 'Marking…' : 'Mark all as read'}
                            </button>
                        ) : null}
                    </div>
                )}
            </div>

            {status && <p className={styles.success} role="status"><Check size={16} aria-hidden="true" /> {status}</p>}
            {actionError && <p className={styles.error} role="alert"><TriangleAlert size={17} aria-hidden="true" /> Couldn’t update notifications. Try marking them again.</p>}
            {loadState === 'error' && (
                <div className={styles.error}>
                    <p role="alert"><TriangleAlert size={17} aria-hidden="true" /> Couldn’t load notifications. Check your connection and try again.</p>
                    <button type="button" className={styles.textAction} onClick={retry} disabled={pending !== null}>Try again</button>
                </div>
            )}
            {isLoading && <div className={styles.loading} role="status"><span aria-hidden="true" /> Loading notifications…</div>}
            {loadState === 'ready' && current && current.notifications.length === 0 && (
                <div className={styles.empty}>
                    <span className={styles.emptyIcon}><Inbox size={23} aria-hidden="true" /></span>
                    <div>
                        <h3>No notifications yet</h3>
                        <p>Updates about your journeys will appear here.</p>
                    </div>
                </div>
            )}
            {!!current?.notifications.length && (
                <ul className={styles.noticeList}>
                    {current.notifications.map(item => {
                        const isRead = read.has(item.id);
                        const href = safeReturn(item.href, '');
                        const validDate = Number.isFinite(Date.parse(item.created_at));
                        return (
                            <li key={item.id} className={styles.noticeRow} data-unread={!isRead}>
                                <div className={styles.noticeCopy}>
                                    {href ? <a href={href}>{item.title}</a> : <p>{item.title}</p>}
                                    <div className={styles.noticeMeta}>
                                        {!isRead && <span>Unread</span>}
                                        {validDate && <time dateTime={item.created_at}>{displayTime(item.created_at)}</time>}
                                    </div>
                                </div>
                                {!isRead && (
                                    <button type="button" className={styles.textAction} disabled={controlsBusy} onClick={() => void mark(item.id)}
                                        aria-label={`Mark "${item.title}" as read`}>
                                        {pending === item.id ? 'Marking…' : 'Mark as read'}
                                    </button>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
            {showPagination && (
                <nav className={styles.pagination} aria-label="Notification pages">
                    <button type="button" className={styles.pageButton} disabled={controlsBusy || page <= 1} onClick={() => changePage(page - 1)} aria-label="Newer notifications">
                        <ChevronLeft size={17} aria-hidden="true" /> Newer
                    </button>
                    <span>Page {page}</span>
                    <button type="button" className={styles.pageButton} disabled={controlsBusy || !current?.has_more} onClick={() => changePage(page + 1)} aria-label="Older notifications">
                        Older <ChevronRight size={17} aria-hidden="true" />
                    </button>
                </nav>
            )}
        </section>
    );
}
