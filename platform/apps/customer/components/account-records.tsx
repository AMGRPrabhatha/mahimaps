import { ArrowRight, CalendarDays, UsersRound } from 'lucide-react';
import { displayTime, formatMoney } from '@mahimaps/core/domain.ts';
import { AccountAnalytics } from './account-analytics';
import { AccountEmpty, AccountSection } from './account-section';
import { AccountHistory, type HistoryRow } from './account-history';
import { Cancellation, QuoteActions } from './account-actions';
import styles from './account-section.module.css';

export type RequestRecord = {
    id: string; reference: string; status: string; pickup_town: string; pickup_address: string;
    destination_town: string; dropoff_address: string; travel_date: string; pickup_time: string;
    adults: number; children: number; small_luggage: number; large_luggage: number; notes?: string | null;
};
export type QuoteRecord = {
    id: string; reference: string; status: string; price_minor: number | string; currency: string;
    pickup_at: string; valid_until: string; version?: number; snapshot?: Record<string, unknown> | null;
};
export type PaymentSummary = { booking_id: string; outstanding_minor: string | number; status: string };
type Payment = { kind: string; amount_minor: number | string; currency: string; reference?: string | null; method?: string | null };
export type BookingRecord = {
    id: string; reference: string; status: string;
    journey: Record<string, unknown> | null;
    driver: { name?: string | null; phone?: string | null; vehicle?: string | null; registration?: string | null } | null;
    payments?: Payment[] | null;
    cancellation_requested_at?: string | null; cancellation_reason?: string | null;
};
export type BookingPage = 'bookings' | 'upcoming' | 'history';

function text(value: unknown) {
    return typeof value === 'string' && value.trim() ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

function when(value: unknown) {
    const date = text(value);
    return date && Number.isFinite(Date.parse(date)) ? displayTime(date) + ' Sri Lanka time' : null;
}

function amount(value: unknown, currency: unknown) {
    const minor = text(value);
    const code = text(currency);
    if (!/^-?\d+$/.test(minor) || !/^[A-Z]{3}$/.test(code)) return 'Not available';
    try { return formatMoney(minor, code); }
    catch { return 'Not available'; }
}

function routeName(pickup: unknown, dropoff: unknown, fallback: string) {
    const start = text(pickup), end = text(dropoff);
    return start && end ? start + ' to ' + end : fallback;
}

function statusText(value: string) { return value.replaceAll('_', ' '); }

function Status({ value }: { value: string }) {
    const tone = ['accepted', 'confirmed', 'complete', 'completed', 'paid', 'picked_up', 'dropped_off'].includes(value) ? 'good'
        : ['cancelled', 'rejected', 'expired', 'withdrawn', 'superseded'].includes(value) ? 'quiet' : 'waiting';
    return <span className={'badge ' + styles.status} data-tone={tone}>{statusText(value)}</span>;
}

const count = (n: number, single: string, multiple = single + 's') => n + ' ' + (n === 1 ? single : multiple);

function Detail({ label, value }: { label: string; value: string | null }) {
    return <div><dt>{label}</dt><dd>{value || 'Not recorded'}</dd></div>;
}

export function AccountRequests({ requests, history }: { requests: RequestRecord[]; history: HistoryRow[] | null }) {
    return (
        <AccountSection description="Keep track of the journeys you’ve requested and review their details." count={count(requests.length, 'request')}>
            <AccountHistory rows={history} />
            {requests.length === 0 && <AccountEmpty title="No ride requests yet" description="Your requests will appear here once you submit a journey plan." />}
            {requests.map(request => (
                <article className={'booking-card ' + styles.record} key={request.id}>
                    <div className={styles.recordTop}>
                        <div><p className={styles.ref}>{request.reference}</p><h2>{routeName(request.pickup_town, request.destination_town, 'Ride request')}</h2></div>
                        <Status value={request.status} />
                    </div>
                    <div className={styles.meta}>
                        {request.travel_date && <span><CalendarDays size={16} aria-hidden="true" /> {request.travel_date}{request.pickup_time && ' · ' + request.pickup_time.slice(0, 5) + ' Sri Lanka time'}</span>}
                        {Number.isFinite(request.adults + request.children) && <span><UsersRound size={16} aria-hidden="true" /> {count(request.adults + request.children, 'traveller')}</span>}
                    </div>
                    <details className={styles.disclosure}>
                        <summary>Journey requirements</summary>
                        <dl className={styles.details}>
                            <Detail label="Pickup address" value={request.pickup_address} />
                            <Detail label="Drop-off address" value={request.dropoff_address} />
                            <Detail label="Luggage" value={Number.isFinite(request.small_luggage + request.large_luggage) ? request.small_luggage + ' small · ' + request.large_luggage + ' large' : null} />
                            {request.notes && <Detail label="Notes" value={request.notes} />}
                        </dl>
                    </details>
                    <a href="/account/quotations" className={styles.inlineLink}>View my quotations <ArrowRight size={15} aria-hidden="true" /></a>
                </article>
            ))}
        </AccountSection>
    );
}

export function AccountQuotations({ quotations, viewedAt }: { quotations: QuoteRecord[]; viewedAt: number }) {
    return (
        <AccountSection description="Review prices, pickup plans and terms before responding to your own quotation." count={count(quotations.length, 'quotation')}>
            {quotations.length === 0 && <AccountEmpty title="No quotations yet" description="Your team-prepared quotations will appear here when they’re ready." />}
            {quotations.map(quote => {
                const date = Date.parse(quote.valid_until);
                const hasDate = Number.isFinite(date);
                const open = quote.status === 'sent' && hasDate && date > viewedAt;
                const status = quote.status === 'sent' && hasDate && date <= viewedAt ? 'expired' : quote.status;
                const snapshot = quote.snapshot ?? {};
                const shown = ['price_minor', 'currency', 'pickup_town', 'destination_town', 'pickup_at'];
                const extras = Object.entries(snapshot).filter(([key, value]) => !shown.includes(key) && text(value));
                return (
                    <article className={'booking-card ' + styles.record} key={quote.id}>
                        <div className={styles.recordTop}>
                            <div><p className={styles.ref}>{quote.reference}{quote.version && ' · Version ' + quote.version}</p><h2>{routeName(snapshot.pickup_town, snapshot.destination_town, 'Journey quotation')}</h2></div>
                            <Status value={status} />
                        </div>
                        <p className={styles.price}>{amount(quote.price_minor, quote.currency)}</p>
                        <dl className={styles.details}>
                            <Detail label="Pickup" value={when(quote.pickup_at) || when(snapshot.pickup_at)} />
                            <Detail label="Valid until" value={when(quote.valid_until)} />
                        </dl>
                        {extras.length > 0 && <details className={styles.disclosure}>
                            <summary>What’s included and booking terms</summary>
                            <dl className={styles.details}>{extras.map(([key, value]) => <Detail key={key} label={key.replaceAll('_', ' ')} value={text(value)} />)}</dl>
                        </details>}
                        {open && <QuoteActions id={quote.id} />}
                    </article>
                );
            })}
        </AccountSection>
    );
}

const bookingCopy: Record<BookingPage, { description: string; emptyTitle: string; emptyText: string }> = {
    bookings: { description: 'Review your booking details, assigned pickup information and payment records.', emptyTitle: 'No bookings yet', emptyText: 'Your bookings will appear here as your arrangements progress.' },
    upcoming: { description: 'Review active journeys, pickup instructions and any remaining balance.', emptyTitle: 'No upcoming journeys', emptyText: 'Active journeys will appear here as your plans come together.' },
    history: { description: 'Find completed and cancelled journeys along with their booking and payment records.', emptyTitle: 'No past journeys yet', emptyText: 'Completed and cancelled journeys will appear here.' },
};

export function AccountBookings({ bookings, summary, page }: { bookings: BookingRecord[]; summary: PaymentSummary[] | null; page: BookingPage }) {
    const copy = bookingCopy[page];
    return (
        <AccountSection description={copy.description} count={count(bookings.length, 'journey', 'journeys')}>
            <AccountAnalytics confirmed={bookings.some(booking => booking.status === 'confirmed')} />
            {bookings.length === 0 && <AccountEmpty title={copy.emptyTitle} description={copy.emptyText} />}
            {bookings.map(booking => {
                const journey = booking.journey;
                const payment = summary?.find(row => row.booking_id === booking.id);
                const payments = Array.isArray(booking.payments) ? booking.payments : [];
                const driver = booking.driver;
                return (
                    <article className={'booking-card ' + styles.record} key={booking.id}>
                        <div className={styles.recordTop}>
                            <div><p className={styles.ref}>{booking.reference}</p><h2>{routeName(journey?.pickup_town, journey?.destination_town, 'Journey booking')}</h2></div>
                            <Status value={booking.status} />
                        </div>
                        {journey ? <>
                            <p className={styles.price}>{amount(journey.price_minor, journey.currency)}</p>
                            <dl className={styles.details}>
                                <Detail label="Pickup time" value={when(journey.pickup_at)} />
                                <Detail label="Pickup address" value={text(journey.pickup_address)} />
                                <Detail label="Drop-off address" value={text(journey.dropoff_address)} />
                            </dl>
                        </> : <p className={styles.helper}>Journey and pickup details are not available yet.</p>}

                        {driver && (driver.name || driver.phone || driver.vehicle || driver.registration) && (
                            <div className={styles.subsection}>
                                <h3>Assigned driver</h3>
                                <p>{driver.name}{driver.phone && <>{driver.name && ' · '}<a className={styles.inlineLink} href={'tel:' + driver.phone}>{driver.phone}</a></>}</p>
                                <p>{[driver.vehicle, driver.registration].filter(Boolean).join(' · ')}</p>
                            </div>
                        )}

                        <div className={styles.subsection}>
                            <h3>Payment records</h3>
                            {journey && <div className={styles.paymentSummary}>
                                <p>Payment status: <strong>{payment ? statusText(payment.status) : 'not available'}</strong></p>
                                <p>Outstanding: <strong>{payment ? amount(payment.outstanding_minor, journey.currency) : 'Not available'}</strong></p>
                            </div>}
                            {payments.length ? <ul className={styles.ledger}>{payments.map((entry, index) => <li key={index}>
                                <div><strong>{statusText(entry.kind)}</strong><span>{[entry.reference, entry.method].filter(Boolean).join(' · ')}</span></div>
                                <strong>{amount(entry.amount_minor, entry.currency)}</strong>
                            </li>)}</ul> : <p className={styles.helper}>No confirmed payment records yet.</p>}
                        </div>

                        {booking.cancellation_requested_at && <div className={styles.review} role="status">
                            <strong>Cancellation requested.</strong> Our team will review it.
                            {booking.cancellation_reason && <p>{booking.cancellation_reason}</p>}
                        </div>}
                        {!booking.cancellation_requested_at && !['completed', 'cancelled', 'dropped_off'].includes(booking.status) && <Cancellation id={booking.id} />}
                    </article>
                );
            })}
        </AccountSection>
    );
}
