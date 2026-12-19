'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Clock3 } from 'lucide-react';
import { slugPath } from '@mahimaps/core/cms.ts';
import type { Content } from '@mahimaps/core/content.ts';
import { travelCategory } from './collection';
import styles from './home-tour-index.module.css';

const initialLimit = 3;

function TourEntry({ tour, lead = false }: { tour: Content; lead?: boolean }) {
    const category = travelCategory(tour);
    const duration = typeof tour.metadata.duration === 'string' ? tour.metadata.duration : '';
    return (
        <Link href={slugPath('tour', tour.slug)} className={lead ? styles.feature : styles.compact}>
            <div className={styles.photo} data-empty={!tour.image_url || undefined}>
                {tour.image_url && <Image src={tour.image_url} alt={tour.image_alt === tour.title ? '' : (tour.image_alt || '')} fill sizes={lead ? '(max-width: 740px) 100vw, 62vw' : '128px'}/>}
            </div>
            <div className={styles.copy}>
                <p className="eyebrow">{category}</p>
                <h3>{tour.title}</h3>
                {duration && <span className={styles.duration}><Clock3 size={13} aria-hidden="true"/>{duration}</span>}
                {tour.summary && <p className={styles.summary}>{tour.summary}</p>}
                <span className={styles.tourLink}>Explore this journey <ArrowUpRight size={15} aria-hidden="true"/></span>
            </div>
        </Link>
    );
}

export function HomeTourIndex({ title, description, tours }: { title: string; description: string; tours: Content[] }) {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [limit, setLimit] = useState(initialLimit);
    const categories = [...new Set(tours.map(travelCategory))];
    const text = query.toLowerCase();
    const filtered = tours.filter(tour => (!category || travelCategory(tour) === category)
        && (tour.title + ' ' + tour.summary).toLowerCase().includes(text));
    const [lead, ...remaining] = filtered.slice(0, limit);
    return (
        <section className={styles.section} id="home-tour-index" aria-labelledby="home-tour-index-title">
            <div className="container">
                <header className={styles.header}>
                    <div>
                        <p className="eyebrow">MAKE ROOM FOR SOMETHING MEMORABLE</p>
                        <h2 id="home-tour-index-title">{title}</h2>
                        <p>{description}</p>
                    </div>
                    <Link className="text-link" href="/tours">View all tours <ArrowUpRight size={16} aria-hidden="true"/></Link>
                </header>
                <div className={styles.finder}>
                    <label>Find your next journey<input type="search" placeholder="Search tours" value={query} onChange={event => { setQuery(event.target.value); setLimit(initialLimit); }}/></label>
                    <label>Tour category<select value={category} onChange={event => { setCategory(event.target.value); setLimit(initialLimit); }}>
                        <option value="">All</option>
                        {categories.map(name => <option key={name} value={name}>{name}</option>)}
                    </select></label>
                    <p role="status">{filtered.length} {filtered.length === 1 ? 'journey' : 'journeys'} to explore</p>
                </div>
                {lead ? <>
                    <TourEntry tour={lead} lead/>
                    {remaining.length > 0 && <ul className={styles.moreTours} aria-label="More tours" role="list">{remaining.map(tour => <li key={tour.slug}><TourEntry tour={tour}/></li>)}</ul>}
                    {limit < filtered.length && <button className={`button secondary ${styles.moreButton}`} onClick={() => setLimit(limit + 6)}>Show more tours <ArrowRight size={17} aria-hidden="true"/></button>}
                </> : <div className="empty">No published journeys match your search. <Link href="/contact">Ask our team about your plans.</Link></div>}
            </div>
        </section>
    );
}
