'use client';
import { useEffect, useState,useCallback } from 'react';
import { browserDB } from './browser';
type Notice = {
    id: string;
    title: string;
    href: string;
    created_at: string;
};
export function NotificationList() {
    const [items, setItems] = useState<Notice[]>([]), [read, setRead] = useState<string[]>([]), [error, setError] = useState(''),[page,setPage]=useState(1),[hasMore,setHasMore]=useState(false),[unread,setUnread]=useState(0);
    const refresh=useCallback(async()=>{try{
        const r = await fetch('/api/notifications?page='+page, { cache: 'no-store' }), p = await r.json();
        if (!r.ok)
            throw new Error(p.error);
        setItems(p.notifications);setHasMore(p.has_more);setUnread(p.unread_count);
        setRead(p.reads.map((r: {
            notification_id: string;
        }) => r.notification_id));
        setError('');
    }
    catch (e) {
        setError(e instanceof Error ? e.message : 'Could not refresh notifications');
    }},[page]);
    useEffect(() => { refresh(); const poll = setInterval(refresh, 30000); let dispose = () => { }; try {
        const db = browserDB();
        const channel = db.channel('notices').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, refresh).subscribe((status: string) => { if (status === 'SUBSCRIBED')
            refresh(); });
        dispose = () => { void db.removeChannel(channel); };
    }
    catch { /* Polling also reports configuration errors. */ } return () => { clearInterval(poll); dispose(); }; }, [refresh]);
    async function mark(id?: string) { const r = await fetch('/api/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }); if (!r.ok)
        setError('Could not update notifications');
    else
        await refresh(); }
    return <section><div className="section-heading"><h2>Notifications <span className="badge">{unread} unread</span></h2><button onClick={() => mark()} className="text-button">Mark all as read</button></div><p role="status">{error}</p>{!items.length && <div className="empty">No notifications yet. Updates about your journeys will appear here.</div>}{items.map(i => <article key={i.id} className="notice"><a href={i.href}>{i.title}</a>{!read.includes(i.id) && <button className="text-button" onClick={() => mark(i.id)}>Mark as read</button>}</article>)}<div className="pagination"><button className="text-button" disabled={page===1} onClick={()=>setPage(page-1)}>Newer notifications</button><span>Page {page}</span><button className="text-button" disabled={!hasMore} onClick={()=>setPage(page+1)}>Older notifications</button></div></section>;
}
export function NotificationBell() { const [count, setCount] = useState<number | null>(null); useEffect(() => { async function refresh() { try {
    const r = await fetch('/api/notifications', { cache: 'no-store' });
    if (!r.ok)
        return;
    const p = await r.json();
    setCount(p.unread_count);
}
catch { /* Keep the last verified count during reconnect. */ } } refresh(); const timer = setInterval(refresh, 30000); let dispose = () => { }; try {
    const db = browserDB(), channel = db.channel('bell').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, refresh).subscribe();
    dispose = () => { void db.removeChannel(channel); };
}
catch { } return () => { clearInterval(timer); dispose(); }; }, []); return <a href="/notifications" aria-label={count === null ? 'Notifications' : `${count} unread notifications`}>Notifications {count !== null && count > 0 && <span className="badge">{count}</span>}</a>; }
