import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowUpRight, ChevronRight, Clock3, MapPin } from 'lucide-react';
import type { Content } from '@mahimaps/core/content.ts';
import { ContentDetails } from './content-details';
import { EnquiryForm } from './enquiry-form';
import { Sections } from './public';
import styles from './tour-detail.module.css';

const bookingNote = 'Contact our local team to confirm the itinerary, inclusions, current price and availability before booking.';

function text(value: unknown) {
    return typeof value === 'string' ? value.trim() : '';
}

export function TourDetail({ item }: { item: Content }) {
    const summary = text(item.summary);
    const duration = text(item.metadata.duration);
    const location = text(item.metadata.location);
    const category = text(item.category);
    const photo = text(item.image_url);
    const sections = (Array.isArray(item.body) ? item.body : []).filter(section => {
        if (section.image_url || section.items?.length) return true;
        const heading = text(section.heading).toLowerCase();
        const copy = text(section.text);
        // Consolidate simple stock paragraphs already shown in the overview or booking note.
        if (copy && copy === summary && (!heading || heading === 'your journey')) return false;
        if (copy && copy === duration && heading === 'duration') return false;
        if (copy && copy === location && heading === 'location') return false;
        if (copy === bookingNote && heading === 'make it yours') return false;
        return Boolean(heading || copy);
    });

    return (
        <article className={['container', styles.page].join(' ')} aria-labelledby="tour-title" data-phone-hero={photo ? "tour" : undefined}>
            <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
                <Link href="/">Home</Link>
                <ChevronRight size={14} aria-hidden="true" />
                <Link href="/tours">Tours</Link>
                <ChevronRight size={14} aria-hidden="true" />
                <span aria-current="page">{item.title}</span>
            </nav>

            <header className={photo ? styles.hero : [styles.hero, styles.textHero].join(' ')}>
                <div className={styles.heroCopy}>
                    <p className={styles.kicker}>{category || 'MahiMaps tours'}</p>
                    <h1 id="tour-title">{item.title}</h1>
                    {summary && <p className={styles.summary}>{summary}</p>}
                    {(duration || location) && (
                        <dl className={styles.facts} aria-label="Tour details">
                            {duration && (
                                <div className={styles.fact}>
                                    <dt><Clock3 size={16} aria-hidden="true" /> Duration</dt>
                                    <dd>{duration}</dd>
                                </div>
                            )}
                            {location && (
                                <div className={styles.fact}>
                                    <dt><MapPin size={16} aria-hidden="true" /> Location</dt>
                                    <dd>{location}</dd>
                                </div>
                            )}
                        </dl>
                    )}
                    <a className={styles.primary} href="#tour-enquiry">
                        Enquire about this tour <ArrowDown size={16} aria-hidden="true" />
                    </a>
                </div>
                {photo && (
                    <div className={styles.photo}>
                        <Image
                            src={photo}
                            alt={item.image_alt || item.title}
                            fill
                            sizes="(max-width: 720px) calc(100vw - 54px), (max-width: 1216px) 53vw, 650px"
                            preload
                        />
                    </div>
                )}
            </header>

            {sections.length > 0 && <div className={styles.story}><Sections body={sections} /></div>}
            <div className={styles.details}><ContentDetails item={item} showQuickFacts={false} /></div>

            <section className={styles.plan} aria-labelledby="tour-plan-title">
                <div className={styles.planCopy}>
                    <p className={styles.kicker}>Good to know</p>
                    <h2 id="tour-plan-title">Before you book</h2>
                    <p>Share your dates, group size and interests. Our local team will help shape your trip and prepare a personal quotation.</p>
                    <p className={styles.note}>{bookingNote}</p>
                    <Link className={styles.inlineLink} href="/contact">
                        Speak with MahiMaps <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                </div>
                <div id="tour-enquiry" className={styles.form} tabIndex={-1}>
                    <EnquiryForm category="tour" subject={'Enquiry: ' + item.title} />
                </div>
            </section>

            <nav aria-label="More ways to explore" className={styles.more}>
                <Link className={styles.inlineLink} href="/tours">
                    <ArrowLeft size={16} aria-hidden="true" /> All tours
                </Link>
                <div className={styles.moreLinks}>
                    <Link className={styles.inlineLink} href="/destinations">
                        Explore destinations <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                    <Link className={styles.inlineLink} href="/shared-taxi">
                        Arrange your onward journey <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                </div>
            </nav>
        </article>
    );
}
