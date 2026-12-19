import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, MapPin } from 'lucide-react';
import type { Content } from '@mahimaps/core/content.ts';
import styles from './home-island-index.module.css';

// Sri Lanka coast, projected and rounded from Natural Earth's public-domain 1:50m Admin 0 data:
// https://www.naturalearthdata.com/about/terms-of-use/
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson
const coast = 'M112.2 42.4L105.9 43.5L101 36.8L99.8 33.9L101.1 31.9L102.4 30.9L104.1 31.2L106.4 37.5Z M102.7 101L105.6 108.6L97.3 103.4L91.9 99L90 95.5L101.2 99.4Z M113.5 24L123.1 24.5L133.3 24.3L140.5 25.7L152.8 41.2L186.3 69.1L204.6 97.4L206.2 103.6L208.8 109L213.1 110.4L216.8 112.9L235 140.2L237.1 145.6L236.8 151.6L237.9 156L242.7 158.2L248.6 159.4L252.5 163.5L257.4 185.3L257.4 192.1L258.8 195.1L281.8 229.1L283.1 233.2L282.8 236.3L283.5 239L288 245L294.9 261.1L298.4 264.8L302.6 279L302.9 306L301.4 318.1L297.1 332.7L292 347L286.5 357.4L279 366.1L253.2 384.7L245.8 388.5L212.3 400.2L187.6 411.2L164.8 414.2L142 408.1L124.8 393.6L115.9 372.3L109.9 350L101.2 325.3L94.4 249L91.2 227.6L86 200.4L86.5 188.7L90.2 177.4L90.2 202.1L93.6 205.2L96.1 202L98.4 176.4L100.3 165.5L109.4 137.2L109.6 132.2L108 121.6L108.1 116.3L121.7 96.4L125.2 84.9L127.1 73.1L126.3 60.3L123.9 47.7L134.8 51.7L140.9 56.1L147 59.1L152 57.6L158.1 57.5L153.8 50.7L141 44.3L119.8 40.4L113.2 35.4L110.6 31.1L111.9 26Z';

// Representative places, not navigational instructions. Coordinates from UNESCO (202/450/451),
// GeoNames (Ella Town 1247148, Ruhunu National Park 1228475) and Getty TGN (Mirissa 8722647).
const indexedPlaces = [
    { slug: 'sigiriya', region: 'Cultural Triangle', lon: 80.75, lat: 7.95 },
    { slug: 'ella', region: 'Hill country', lon: 81.0463, lat: 6.8756 },
    { slug: 'kandy', region: 'Central Highlands', lon: 80.6403, lat: 7.2936 },
    { slug: 'yala', region: 'National park', lon: 81.4667, lat: 6.35 },
    { slug: 'galle', region: 'Southwest coast', lon: 80.2163, lat: 6.0281 },
    { slug: 'mirissa', region: 'South coast', lon: 80.45, lat: 5.95 },
] as const;

function mapPoint(lon: number, lat: number) {
    return [Math.round((86 + (lon - 79.707812) * 100) * 10) / 10, Math.round((24 + (9.812695 - lat) * 101) * 10) / 10];
}

export function HomeIslandIndex({ destinations }: { destinations: Content[] }) {
    const available = new Map(destinations.map(destination => [destination.slug, destination]));
    const places = indexedPlaces.flatMap(place => {
        const entry = available.get(place.slug);
        return entry ? [{ ...place, entry }] : [];
    });
    if (!places.length) return null;

    return (
        <section className={styles.section} id="home-island-index" aria-labelledby="home-island-index-title">
            <div className="container">
                <div className={styles.heading}>
                    <p className="eyebrow">A TRAVELLER’S MAP</p>
                    <h2 id="home-island-index-title">Sri Lanka, at a glance.</h2>
                    <p>Get your bearings, then choose a place to explore.</p>
                </div>
                <div className={styles.layout}>
                    <div className={styles.atlas} aria-hidden="true">
                        <svg className={styles.map} viewBox="0 0 390 446" focusable="false">
                            <defs>
                                <linearGradient id="home-island-green" x1="0" x2="1" y1="0" y2="1">
                                    <stop stopColor="#edf3b4"/>
                                    <stop offset=".57" stopColor="#d2e597"/>
                                    <stop offset="1" stopColor="#a9c785"/>
                                </linearGradient>
                                <radialGradient id="home-island-water">
                                    <stop offset=".18" stopColor="#a8e0df" stopOpacity=".8"/>
                                    <stop offset=".65" stopColor="#d4efec" stopOpacity=".68"/>
                                    <stop offset="1" stopColor="#f7fcfa" stopOpacity="0"/>
                                </radialGradient>
                                <clipPath id="home-island-shore">
                                    <path d={coast}/>
                                </clipPath>
                            </defs>
                            <ellipse cx="197" cy="220" rx="194" ry="222" fill="url(#home-island-water)"/>
                            <path d={coast} fill="url(#home-island-green)" stroke="#82a365" strokeWidth=".85" strokeLinejoin="round"/>
                            <g clipPath="url(#home-island-shore)">
                                <path d="M97 300c31-17 43-48 87-59 45-12 45-60 111-51l57 89-41 168H100Z" fill="#7bac69" opacity=".12"/>
                                <path d="M91 334c31-12 41-63 87-65 47-1 58-48 110-41l48 82-46 117H94Z" fill="#629359" opacity=".12"/>
                                <path d="M113 321c28-10 31-52 69-52 43-1 59-42 105-40m-159 92c23-10 33-38 58-39 39-2 55-34 94-36m-140 82c29-16 25-30 52-34 27-3 56-30 84-31"
                                    fill="none" stroke="#57845a" strokeOpacity=".32" strokeWidth="1.2" strokeLinecap="round"/>
                            </g>
                            <g transform="translate(55 65)" fill="#4c756c">
                                <text x="0" y="-13" textAnchor="middle" fontSize="10" fontWeight="700">N</text>
                                <path d="M0 -6 4 6 0 3-4 6Z"/>
                            </g>
                            {places.map(({ slug, lon, lat }, index) => {
                                const [x, y] = mapPoint(lon, lat);
                                return (
                                    <g key={slug} transform={`translate(${x} ${y})`} data-map-place={slug}>
                                        <circle r="12" fill="#fff" fillOpacity=".75"/>
                                        <circle r="10" fill="#245e51"/>
                                        <text fill="#fff" textAnchor="middle" y="3.5" fontSize="10.5" fontWeight="800">{index + 1}</text>
                                    </g>
                                );
                            })}
                        </svg>
                        <span className={styles.mapNote}>Approximate locations</span>
                    </div>
                    <ul className={styles.places} aria-label="Places to explore" role="list">
                        {places.map(({ slug, region, entry }, index) => (
                            <li key={slug}>
                                <Link href={`/destinations/${slug}`} className={styles.place} aria-labelledby={`home-island-place-${slug}`}>
                                    <span className={styles.thumb} aria-hidden="true">
                                        {entry.image_url
                                            ? <Image src={entry.image_url} alt="" fill sizes="(max-width: 740px) 52px, 76px"/>
                                            : <MapPin size={20} strokeWidth={1.7}/>}
                                    </span>
                                    <span className={styles.placeCopy}>
                                        <span className={styles.placeName} id={`home-island-place-${slug}`}>{entry.title}</span>
                                        <span className={styles.region}>{index + 1} · {region}</span>
                                    </span>
                                    <ArrowUpRight className={styles.arrow} size={16} strokeWidth={1.7} aria-hidden="true"/>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </section>
    );
}
