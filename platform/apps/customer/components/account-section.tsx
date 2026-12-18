import Link from 'next/link';
import { ArrowRight, ChevronRight, CircleAlert, MapPin, Route } from 'lucide-react';
import type { ReactNode } from 'react';
import overview from './account-overview.module.css';
import styles from './account-section.module.css';

export function AccountSectionHeader({ title }: { title: string }) {
    return (
        <section className={overview.pageHeader} aria-labelledby="account-section-title">
            <nav aria-label="Breadcrumb" className={overview.breadcrumb}>
                <Link href="/">Home</Link><ChevronRight size={13} aria-hidden="true" />
                <Link href="/account">Your MahiMaps</Link><ChevronRight size={13} aria-hidden="true" />
                <span aria-current="page">{title}</span>
            </nav>
            <p className={overview.kicker}><MapPin size={15} aria-hidden="true" /> My account</p>
            <h1 id="account-section-title">{title}</h1>
        </section>
    );
}

export function AccountSection({ children, description, count }: { children: ReactNode; description?: string; count?: string }) {
    return (
        <div className={styles.stack}>
            {description && <div className={styles.lead}><p>{description}</p>{count && <span>{count}</span>}</div>}
            {children}
        </div>
    );
}

export function AccountEmpty({ title, description }: { title: string; description: string }) {
    return (
        <section className={styles.empty}>
            <span className={styles.icon}><Route size={22} aria-hidden="true" /></span>
            <div>
                <h2>{title}</h2>
                <p>{description}</p>
                <a className={styles.inlineLink} href="/shared-taxi#request">Plan your next journey <ArrowRight size={15} aria-hidden="true" /></a>
            </div>
        </section>
    );
}

export function AccountSectionError({ page }: { page: string }) {
    return (
        <section className={styles.panel}>
            <div className={styles.error} role="alert"><CircleAlert size={18} aria-hidden="true" /> This page couldn’t be loaded. Your account data hasn’t changed.</div>
            <a href={'/account/' + page} className={styles.inlineLink}>Try again <ArrowRight size={15} aria-hidden="true" /></a>
        </section>
    );
}

export function AccountSectionLoading() {
    return <div className={styles.loading} role="status"><span aria-hidden="true" /> Loading your account details…</div>;
}

export function AccountSupport() {
    return (
        <AccountSection description="Get help with a request, quotation or booking.">
            <section className={styles.panel}>
                <h2>We’re here to help.</h2>
                <p>Have your request or booking reference ready so we can find your journey.</p>
                <p className={styles.helper}>Keep private contact and payment details out of public communities.</p>
                <a href="/contact" className={styles.primary}>Contact support <ArrowRight size={16} aria-hidden="true" /></a>
            </section>
        </AccountSection>
    );
}
