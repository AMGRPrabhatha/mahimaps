import { Suspense } from 'react';
import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import { configured, user } from '@mahimaps/core/server.ts';
import { customerFeedbackSnapshotSchema, profileCanLeaveFeedback } from '@mahimaps/core/feedback.ts';
import { AccountFeedback } from '../../../components/account-feedback';
import { configuredChannels } from '@mahimaps/core/delivery.ts';
import { SignOut } from '@mahimaps/core/auth-form.tsx';
import { AccountAnalytics } from '../../../components/account-analytics';
import { AccountOverview, AccountOverviewHeader } from '../../../components/account-overview';
import { AccountSectionError, AccountSectionHeader, AccountSectionLoading, AccountSupport } from '../../../components/account-section';
import { AccountBookings, AccountQuotations, AccountRequests, type BookingRecord, type PaymentSummary, type QuoteRecord, type RequestRecord } from '../../../components/account-records';
import type { HistoryRow } from '../../../components/account-history';
import { ProfileForm, ProfilePrivacy, LinkContact } from '../../../components/account-actions';
import { OverviewNotifications } from '../../../components/overview-notifications';
import styles from '../../../components/account-section.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My account', robots: { index: false, follow: false } };

const titles = {
    requests: 'My ride requests',
    quotations: 'My quotations',
    bookings: 'My bookings',
    upcoming: 'Upcoming journeys',
    history: 'Trip history',
    notifications: 'Notifications',
    profile: 'Profile settings',
    feedback: 'Leave feedback',
    support: 'Help & support',
} as const;
type Section = keyof typeof titles;
type Session = Awaited<ReturnType<typeof user>>;

async function read<T>(load: () => PromiseLike<T>): Promise<T | null> {
    try { return await load(); }
    catch { return null; }
}

async function readQuotations({ client, user: customer }: Session) {
    const result = await read(() => client.from('quotations').select('*').eq('customer_id', customer.id).order('created_at', { ascending: false }));
    return { result, viewedAt: Date.now() };
}

async function SectionContent({ page, session }: { page: Section; session: Session }) {
    const { client, user: customer } = session;
    if (page === 'notifications') return <OverviewNotifications heading="Journey updates" />;
    if (page === 'support') return <AccountSupport />;
    if (page === 'feedback') {
        const result = await read(() => client.rpc('customer_feedback_snapshot'));
        const snapshot = result && !result.error ? customerFeedbackSnapshotSchema.safeParse(result.data) : null;
        return snapshot?.success ? <AccountFeedback snapshot={snapshot.data} /> : <AccountSectionError page={page} />;
    }
    if (page === 'profile') {
        const profile = await read(() => client.from('profiles').select('full_name,email,phone,whatsapp,country,notification_method,deletion_requested_at').eq('id', customer.id).single());
        if (!profile || profile.error || !profile.data) return <AccountSectionError page={page} />;
        const data = profile.data;
        const local = process.env.MAHIMAPS_LOCAL_TESTING === '1';
        const email = local ? data.email : customer.email || data.email;
        const phone = local ? data.phone : customer.phone || data.phone;
        const emailVerified = !local && !!customer.email && !!customer.email_confirmed_at && email === customer.email;
        const phoneVerified = !local && !!customer.phone && !!customer.phone_confirmed_at && phone === customer.phone;
        const smsAvailable = local || (phoneVerified && configuredChannels().includes('sms'));
        const hasVerification = !!(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY && process.env.SUPABASE_SECRET_KEY);
        return <div className={styles.stack}>
            <ProfileForm
                profile={{ full_name: data.full_name, whatsapp: data.whatsapp, country: data.country, notification_method: data.notification_method }}
                email={email ? { value: email, verified: emailVerified } : null}
                phone={phone ? { value: phone, verified: phoneVerified } : null}
                mode={local ? 'local' : 'live'}
                smsAvailable={smsAvailable}
            />
            <LinkContact availability={local ? 'local' : hasVerification ? 'ready' : 'unconfigured'} />
            {profileCanLeaveFeedback({ full_name: data.full_name, email, phone, deletion_requested_at: data.deletion_requested_at }) && <section className={styles.panel}><h2>Share your experience</h2><p>Leave feedback for the MahiMaps team from your account.</p><Link href="/account/feedback" className={styles.primary}>Leave feedback</Link></section>}
            <ProfilePrivacy deletionRequested={!!data.deletion_requested_at} />
        </div>;
    }
    if (page === 'requests') {
        const [requests, history] = await Promise.all([
            read(() => client.from('ride_requests').select('id,reference,status,pickup_town,pickup_address,destination_town,dropoff_address,travel_date,pickup_time,adults,children,small_luggage,large_luggage,notes').eq('customer_id', customer.id).order('created_at', { ascending: false })),
            read(() => client.rpc('customer_history', { request_uuid: null })),
        ]);
        if (!requests || requests.error) return <AccountSectionError page={page} />;
        return <AccountRequests requests={(requests.data || []) as RequestRecord[]}
            history={history && !history.error ? (history.data || []) as HistoryRow[] : null} />;
    }
    if (page === 'quotations') {
        const { result, viewedAt } = await readQuotations(session);
        return !result || result.error ? <AccountSectionError page={page} /> : <AccountQuotations quotations={(result.data || []) as QuoteRecord[]} viewedAt={viewedAt} />;
    }
    const [bookings, summary] = await Promise.all([read(() => client.rpc('customer_bookings')), read(() => client.rpc('customer_payment_summary'))]);
    if (!bookings || bookings.error) return <AccountSectionError page={page} />;
    const rows = ((bookings.data || []) as BookingRecord[]).filter(booking =>
        page === 'history' ? ['completed', 'cancelled'].includes(booking.status)
            : page === 'upcoming' ? !['completed', 'cancelled'].includes(booking.status) : true);
    return <AccountBookings bookings={rows} page={page}
        summary={summary && !summary.error ? (summary.data || []) as PaymentSummary[] : null} />;
}

export default async function Account({ params }: {
    params: Promise<{
        section?: string[];
    }>;
}) {
    const { section } = await params;
    const page = section?.[0] || 'overview';
    if ((page !== 'overview' && !Object.hasOwn(titles, page)) || (section && section.length > 1))
        notFound();
    if (!configured())
        return <div className="progress-error"><h1 style={{ fontSize: '2rem' }}>Account service awaiting configuration</h1><p>Supabase has not been connected in this environment. <Link href="/contact">Contact our team</Link> for help.</p></div>;
    const session = await user().catch(() => null);
    if (!session)
        redirect('/login?next=' + encodeURIComponent('/account/' + (page === 'overview' ? '' : page)));
    const overview = page === 'overview';
    const sectionPage = page as Section;
    return <>
        <AccountAnalytics />
        {overview ? <AccountOverviewHeader /> : <AccountSectionHeader title={titles[sectionPage]} />}
        <section className="section"><div className="container account-shell">
            <aside className="account-nav">{[['', 'Overview'], ['requests', 'My Ride Requests'], ['quotations', 'My Quotations'], ['bookings', 'My Bookings'], ['upcoming', 'Upcoming Journeys'], ['history', 'Trip History'], ['notifications', 'Notifications'], ['profile', 'Profile Settings'], ['feedback', 'Leave Feedback'], ['support', 'Help & Support']].map(([s, t]) => <Link key={s} href={'/account' + (s ? '/' + s : '')}>{t}</Link>)}<SignOut /></aside>
            <div>{overview ? <AccountOverview /> :
                <Suspense key={sectionPage} fallback={<AccountSectionLoading />}><SectionContent page={sectionPage} session={session} /></Suspense>}
            </div>
        </div></section>
    </>;
}
