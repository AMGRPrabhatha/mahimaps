import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Mail, Phone, MapPin } from 'lucide-react';
import { slugPath } from '@mahimaps/core/cms.ts';
import type { Content } from '@mahimaps/core/content.ts';
import { EnquiryForm } from './enquiry-form';
import { bookingSteps, CTA, FAQ } from './public';
import styles from './home-story-sections.module.css';

type Copy = { title: string; description: string };

export function HomeJourneyIndex({ title, description, services, featuredTours }: Copy & { services: Content[]; featuredTours: Content[] }) {
    return (
        <section id="shared-taxi-intro" className={styles.section} aria-labelledby="home-journey-index-title">
            <div className="container">
                <header className={styles.indexHeader}>
                    <p className="eyebrow">A LITTLE INSPIRATION</p>
                    <h2 id="home-journey-index-title">{title}</h2>
                    <p>{description}</p>
                    <Link className="text-link" href="/shared-taxi">Get to know Shared Taxi <ArrowUpRight size={16} aria-hidden="true"/></Link>
                </header>
                <ol className={styles.journeyIndex} aria-label="Travel categories" role="list">
                    {services.map((service, index) => (
                        <li key={service.slug}>
                            <Link href={slugPath('service', service.slug)} aria-labelledby={'home-journey-name-' + index}>
                                <span className={styles.ordinal} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                                <h3 id={'home-journey-name-' + index}>{service.title}</h3>
                                {service.summary && <p>{service.summary}</p>}
                                <ArrowUpRight className={styles.journeyArrow} size={20} aria-hidden="true"/>
                            </Link>
                        </li>
                    ))}
                </ol>
                {featuredTours.length > 0 && <div className={styles.quickTours}>
                    <span>Start with a tour</span>
                    <ul aria-label="Tour suggestions" role="list">{featuredTours.map(tour => <li key={tour.slug}>
                        <Link className="text-link" href={slugPath('tour', tour.slug)}>{tour.title}<ArrowUpRight size={13} aria-hidden="true"/></Link>
                    </li>)}</ul>
                </div>}
            </div>
        </section>
    );
}

export function HomeJourneyProcess({ title, description, image, alt, leftFocus }: Copy & { image: string; alt: string; leftFocus: boolean }) {
    return (
        <section id="home-journey-process" className={styles.process} aria-labelledby="home-journey-process-title">
            <div className={`container ${styles.processGrid}`}>
                <div className={styles.processIntro}>
                    <p className="eyebrow">SHARED RIDES. PERSONAL ARRANGEMENTS.</p>
                    <h2 id="home-journey-process-title">{title}</h2>
                    <p>{description}</p>
                    <Link className="button" href="/shared-taxi#request">Request a Shared Taxi<ArrowUpRight size={17} aria-hidden="true"/></Link>
                    <div className={`shared-story-image ${styles.processPhoto}`}>
                        <Image src={image} alt={alt} fill sizes="(max-width:740px) 100vw, 43vw" style={leftFocus ? { objectPosition: '25% center' } : undefined}/>
                    </div>
                </div>
                <ol className={styles.timeline} aria-label="How your booking works" role="list">
                    {bookingSteps.map(({ title: step, text }, index) => (
                        <li key={step}>
                            <span className={styles.marker} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                            <div><h3>{step}</h3><p>{text}</p></div>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

export function HomeTravellerStories({ title, stories }: { title: string; stories: Content[] }) {
    if (stories.length === 0) return null;
    return (
        <section id="home-traveller-stories" className={styles.section} aria-labelledby="home-stories-title">
            <div className="container">
                <header className={styles.indexHeader}>
                    <p className="eyebrow">FROM OUR TRAVELLERS</p>
                    <h2 id="home-stories-title">{title}</h2>
                </header>
                <div className={styles.quotes}>{stories.slice(0, 3).map(story =>
                    <figure key={story.slug}><blockquote>{story.summary}</blockquote><figcaption>{story.title}</figcaption></figure>,
                )}</div>
            </div>
        </section>
    );
}

export function HomeContact({ title, description, email, phone, address }: Copy & { email: string; phone: string; address: string }) {
    return (
        <section id="home-contact" className={styles.section} aria-labelledby="home-contact-title">
            <div className="container">
                <div className={styles.contact}>
                    <div className={styles.contactInfo}>
                        <p className="eyebrow">A REAL TEAM, RIGHT HERE</p>
                        <h2 id="home-contact-title">{title}</h2>
                        <p>{description}</p>
                        <address>
                            <a href={'mailto:' + email}><Mail size={16} aria-hidden="true"/><span>{email}</span></a>
                            <a href={'tel:' + phone.replaceAll(' ', '')}><Phone size={16} aria-hidden="true"/><span>{phone}</span></a>
                            <p><MapPin size={16} aria-hidden="true"/><span>{address}</span></p>
                        </address>
                        <div className={styles.contactPhoto}><Image src="/assets/images/home-contact-surfing.jpg" alt="Surfer riding a wave along the coast" fill sizes="(max-width:820px) 100vw, 34vw"/></div>
                    </div>
                    <div className={styles.contactForm}><EnquiryForm/></div>
                </div>
            </div>
        </section>
    );
}

export function HomeFaq({ title, description, items }: Copy & { items: { question: string; answer: string }[] }) {
    return (
        <section id="home-faq" className={styles.section} aria-labelledby="home-faq-title">
            <div className="container">
                <header className={styles.indexHeader}>
                    <p className="eyebrow">BEFORE YOU SET OFF</p>
                    <h2 id="home-faq-title">{title}</h2>
                    <p>{description}</p>
                </header>
                <div className={styles.faqIndex}>
                    <FAQ items={items.slice(0, 6)}/>
                    <Link className="text-link" href="/faq">All your questions <ArrowUpRight size={16} aria-hidden="true"/></Link>
                </div>
                <div className={styles.close}><CTA/></div>
            </div>
        </section>
    );
}
