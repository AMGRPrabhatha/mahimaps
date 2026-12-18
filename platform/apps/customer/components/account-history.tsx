import { displayTime } from '@mahimaps/core/domain.ts';
import styles from './account-section.module.css';

export type HistoryRow = {
    id?: string;
    entity_type: string;
    old_status: string | null;
    new_status: string;
    created_at: string;
};

export function AccountHistory({ rows }: { rows: HistoryRow[] | null }) {
    return (
        <details className={styles.history}>
            <summary>My request and booking status history</summary>
            {rows === null ? <p role="alert" className={styles.error}>Status history couldn’t be loaded. Try refreshing this page.</p>
                : rows.length === 0 ? <p>No status changes yet.</p>
                : <ol className={styles.timeline}>{rows.map((row, index) => (
                    <li key={row.id ?? index}>
                        <div><strong>{row.entity_type === 'ride_requests' ? 'Request' : row.entity_type === 'quotations' ? 'Quotation' : 'Booking'}</strong>
                            <span>{row.old_status?.replaceAll('_', ' ') || 'created'} to {row.new_status.replaceAll('_', ' ')}</span></div>
                        {Number.isFinite(Date.parse(row.created_at)) && <time dateTime={row.created_at}>{displayTime(row.created_at)}</time>}
                    </li>
                ))}</ol>}
        </details>
    );
}
