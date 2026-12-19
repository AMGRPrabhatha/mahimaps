import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowUpRight, ChevronRight } from 'lucide-react';
import type { Content } from '@mahimaps/core/content.ts';
import { ContentDetails } from './content-details';
import { EnquiryForm } from './enquiry-form';
import { Sections } from './public';
import styles from './destination-detail.module.css';

export function DestinationDetail({ item }: { item: Content }) {
    const summary = item.summary?.trim();
    // Some destinations use the same plain introduction as both summary and body.
    const body = (Array.isArray(item.body) ? item.body : []).filter(section =>
        section.heading || section.image_url || section.items?.length || (section.text?.trim() && section.text.trim() !== summary),
    );

    return (
        <article className={`container ${styles.page}`} aria-labelledby="destination-title" data-phone-hero={item.image_url ? "destination" : undefined}>
            <nav className={styles.breadcrumb} aria-label="Breadcrumb">
                <Link href="/">Home</Link>
                <ChevronRight size={14} aria-hidden="true" />
                <Link href="/destinations">Destinations</Link>
                <ChevronRight size={14} aria-hidden="true" />
                <span aria-current="page">{item.title}</span>
            </nav>

            <header className={`${styles.hero}${item.image_url ? '' : ` ${styles.textHero}`}`}>
                <div className={styles.heroCopy}>
                    <p className={styles.kicker}>{item.category || 'Explore with MahiMaps'}</p>
                    <h1 id="destination-title">{item.title}</h1>
                    {summary && <p className={styles.summary}>{item.summary}</p>}
                    <a className={styles.primary} href="#destination-enquiry">
                        Plan this visit <ArrowDown size={16} aria-hidden="true" />
                    </a>
                </div>
                {item.image_url && (
                    <div className={styles.photo}>
                        <Image
                            src={item.image_url}
                            alt={item.image_alt || item.title}
                            fill
                            sizes="(max-width: 720px) calc(100vw - 54px), (max-width: 1200px) 54vw, 625px"
                            preload
                        />
                    </div>
                )}
            </header>

            <div className={styles.story}>
                <Sections body={body} />
                <ContentDetails item={item} />
            </div>

            <section className={styles.enquiry} aria-labelledby="destination-plan-title">
                <div className={styles.enquiryCopy}>
                    <p className={styles.kicker}>Make it yours</p>
                    <h2 id="destination-plan-title">Let’s plan your experience.</h2>
                    <p>Share your dates, interests and travel requirements. Our local team will help you shape the details and confirm a personal quotation.</p>
                    <p className={styles.note}>Confirm your itinerary, inclusions, current pricing and availability with our team before booking.</p>
                    <Link href="/contact" className={styles.inlineLink}>
                        Speak with MahiMaps <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                </div>
                <div id="destination-enquiry" className={styles.enquiryForm} tabIndex={-1}>
                    <EnquiryForm category="destination" subject={'Enquiry: ' + item.title} />
                </div>
            </section>

            <nav className={styles.more} aria-label="More ways to explore">
                <Link href="/destinations" className={styles.inlineLink}>
                    <ArrowLeft size={16} aria-hidden="true" /> Explore destinations
                </Link>
                <Link href="/shared-taxi" className={styles.inlineLink}>
                    Arrange your onward journey <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
            </nav>
        </article>
    );
}
