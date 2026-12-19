'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Clock3, Search } from 'lucide-react';
import { slugPath } from '@mahimaps/core/cms.ts';
import type { Content } from '@mahimaps/core/content.ts';
import { travelCategory } from './collection';
import styles from './home-tour-index.module.css';

const initialLimit = 3;

function TourEntry({ tour, lead }: { tour: Content; lead: boolean }) {
    const category = travelCategory(tour);
    const duration = typeof tour.metadata.duration === 'string' ? tour.metadata.duration : '';
    const titleId = 'home-tour-name-' + tour.slug;

    return (
        <Link href={slugPath('tour', tour.slug)} className={styles.entry} aria-labelledby={titleId}>
            {tour.image_url && <div className={styles.photo}>
                <Image
                    src={tour.image_url}
                    alt={tour.image_alt === tour.title ? '' : (tour.image_alt || '')}
                    fill
                    sizes={lead ? '(max-width: 740px) 100vw, 51vw' : '(max-width: 740px) 50vw, 32vw'}
                />
            </div>}
            <div className={styles.copy}>
                <p className="eyebrow">{category}</p>
                <h3 id={titleId}>{tour.title}</h3>
                {duration && <span className={styles.duration}><Clock3 size={13} aria-hidden="true"/>{duration}</span>}
                {tour.summary && <p className={styles.summary}>{tour.summary}</p>}
                <span className={styles.tourLink}>Explore this journey <ArrowUpRight size={15} aria-hidden="true"/></span>
            </div>
        </Link>
    );
}

export function HomeTourIndex({ title, description, tours }: { title: string; description: string; tours: Content[] }) {
    const searchRef = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [limit, setLimit] = useState(initialLimit);
    const categories = [...new Set(tours.map(travelCategory))];
    const text = query.toLowerCase();
    const filtered = tours.filter(tour => (!category || travelCategory(tour) === category)
        && (tour.title + ' ' + tour.summary).toLowerCase().includes(text));
    const visible = filtered.slice(0, limit);
    const reset = () => { setQuery(''); setCategory(''); setLimit(initialLimit); searchRef.current?.focus(); };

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
                <div className={styles.finder} role="group" aria-label="Tour filters">
                    <label>Find your next journey
                        <span className={styles.searchField}>
                            <Search size={17} aria-hidden="true"/>
                            <input ref={searchRef} type="search" placeholder="Search tours" value={query} onChange={event => { setQuery(event.target.value); setLimit(initialLimit); }}/>
                        </span>
                    </label>
                    <label>Tour category
                        <select value={category} onChange={event => { setCategory(event.target.value); setLimit(initialLimit); }}>
                            <option value="">All</option>
                            {categories.map(name => <option key={name} value={name}>{name}</option>)}
                        </select>
                    </label>
                    <p className={styles.count} role="status">{filtered.length} {filtered.length === 1 ? 'journey' : 'journeys'} to explore</p>
                </div>
                {visible.length > 0 ? <>
                    <ul className={styles.covers} data-count={Math.min(initialLimit, visible.length)} aria-label="Tours to explore" role="list">
                        {visible.map((tour, index) => <li key={tour.slug}><TourEntry tour={tour} lead={index === 0}/></li>)}
                    </ul>
                    {limit < filtered.length && <button className={styles.moreButton} onClick={() => setLimit(limit + 6)}>Show more tours <ArrowRight size={16} aria-hidden="true"/></button>}
                </> : <div className={styles.empty}>
                    <p>No published journeys match your search.</p>
                    {(query || category) && <button className={styles.moreButton} onClick={reset}>Clear filters</button>}
                    <Link className="text-link" href="/contact">Ask our team about your plans. <ArrowUpRight size={15} aria-hidden="true"/></Link>
                </div>}
            </div>
        </section>
    );
}
