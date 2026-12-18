import Link from 'next/link';
import { ArrowRight, ArrowUpRight, ChevronRight, Compass, MapPin } from 'lucide-react';
import { OverviewNotifications } from './overview-notifications';
import styles from './account-overview.module.css';

export function AccountOverviewHeader() {
    return (
        <section className={styles.pageHeader} aria-labelledby="account-overview-title">
            <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
                <Link href="/">Home</Link>
                <ChevronRight size={13} aria-hidden="true" />
                <span aria-current="page">Your MahiMaps</span>
            </nav>
            <p className={styles.kicker}><MapPin size={15} aria-hidden="true" /> My account</p>
            <h1 id="account-overview-title">Your MahiMaps</h1>
        </section>
    );
}

export function AccountOverview() {
    return (
        <div className={styles.overview}>
            <section className={styles.welcome} aria-labelledby="overview-welcome-title">
                <div className={styles.welcomeCopy}>
                    <p className={styles.kicker}>Your travel home</p>
                    <h2 id="overview-welcome-title">Your journey, all in one place.</h2>
                    <p>Track your requests, review personalized quotations and find your confirmed pickup details.</p>
                </div>
                <Compass className={styles.compass} size={90} strokeWidth={1} aria-hidden="true" />
                <div className={styles.actions}>
                    <a href="/shared-taxi#request" className={styles.primary}>
                        Request a Shared Taxi <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                    <Link href="/account/requests" className={styles.secondary}>
                        My ride requests <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                </div>
            </section>
            <OverviewNotifications />
        </div>
    );
}
