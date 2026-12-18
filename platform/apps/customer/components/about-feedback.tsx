import Link from 'next/link';
import { ArrowLeft, ArrowRight, Quote, Star } from 'lucide-react';
import { configured, db } from '@mahimaps/core/server.ts';
import { publicFeedbackPageSchema, publicFeedbackPageSize, type PublishedFeedbackPage } from '@mahimaps/core/feedback.ts';
import styles from './feedback.module.css';

async function loadPublicFeedback(page: number): Promise<PublishedFeedbackPage | null> {
    if (!configured()) return { rows: [], count: 0 };
    try {
        const { data, error } = await (await db()).rpc('published_customer_feedback', { page_number: page });
        if (error) return null;
        const parsed = publicFeedbackPageSchema.safeParse(data);
        return parsed.success ? parsed.data : null;
    } catch { return null; }
}

const aboutPage = (page: number) => page > 1 ? '/about?feedbackPage=' + page + '#traveller-feedback' : '/about#traveller-feedback';

export async function AboutFeedback({ page }: { page: number }) {
    const approved = await loadPublicFeedback(page);
    const pages = Math.ceil((approved?.count || 0) / publicFeedbackPageSize);

    return <section id="traveller-feedback" className={styles.about} aria-labelledby="traveller-feedback-title">
        <div className="container">
            <div className={styles.aboutPanel}>
                <div className={styles.aboutHeader}>
                    <div>
                        <p className="eyebrow">TRAVELLER FEEDBACK</p>
                        <h2 id="traveller-feedback-title">What travellers say.</h2>
                        <p>Feedback from MahiMaps account holders, shared with their permission.</p>
                    </div>
                    <Link href="/account/feedback" className="button secondary">Leave feedback <ArrowRight size={16} aria-hidden="true" /></Link>
                </div>
                {approved?.rows.length ? <>
                    {approved.rows.length > 1 && <p className={styles.swipeNote}>Swipe to read more feedback</p>}
                    <ul className={styles.cards} data-single={approved.rows.length === 1} role="list" aria-label="Approved traveller feedback" tabIndex={approved.rows.length > 1 ? 0 : undefined}>
                        {approved.rows.map(item => <li className={styles.card} key={item.id}>
                            <figure>
                                <div className={styles.cardTop}>
                                    <Quote aria-hidden="true" size={22} className={styles.quoteIcon} />
                                    <span className={styles.rating} aria-label={item.rating + ' out of 5 stars'} role="img">
                                        {[1, 2, 3, 4, 5].map(value => <Star key={value} size={15} aria-hidden="true" fill={value <= item.rating ? 'currentColor' : 'none'} />)}
                                    </span>
                                </div>
                                <blockquote>{item.comment}</blockquote><figcaption>{item.public_name}</figcaption>
                            </figure>
                        </li>)}
                    </ul>
                </> : <p className={styles.aboutEmpty}>{!approved ? 'Traveller feedback is temporarily unavailable.' : approved.count ? 'No feedback on this page.' : 'No published feedback yet. Share your experience to help future travellers.'}</p>}
                {approved && (pages > 1 || page > 1) && <nav className={styles.pagination} aria-label="Traveller feedback pages">
                    {page > 1 && <Link href={aboutPage(page <= pages ? page - 1 : 1)}><ArrowLeft size={15} aria-hidden="true" /> {page <= pages ? 'Newer feedback' : 'Latest feedback'}</Link>}
                    {page < pages && <Link href={aboutPage(page + 1)}>Older feedback <ArrowRight size={15} aria-hidden="true" /></Link>}
                </nav>}
            </div>
        </div>
    </section>;
}
