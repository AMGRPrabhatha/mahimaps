import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Compass, MapPin } from 'lucide-react';
import type { Content } from '@mahimaps/core/content.ts';
import { slugPath } from '@mahimaps/core/cms.ts';
import styles from './home-destinations.module.css';

export function HomeDestinations({ title, description, items }: { title: string; description: string; items: Content[] }) {
    const [feature, ...places] = items;

    return (
        <section className="section" id="home-destinations" aria-labelledby="home-destinations-title">
            <div className="container">
                <div className={styles.atlas}>
                    <header className={styles.heading}>
                        <div>
                            <p className={styles.kicker}><Compass size={15} aria-hidden="true" />One island. Many worlds.</p>
                            <h2 id="home-destinations-title">{title}</h2>
                            <p className={styles.intro}>{description}</p>
                        </div>
                        <Link className={styles.all} href="/destinations">All destinations <ArrowUpRight size={17} aria-hidden="true" /></Link>
                    </header>

                    {feature ? (
                        <div className={styles.layout} data-single={places.length === 0} data-long-list={places.length > 5}>
                            <Link className={styles.feature} href={slugPath(feature.kind, feature.slug)} aria-label={'Explore ' + feature.title}>
                                {feature.image_url?.trim() && <Image src={feature.image_url} alt={feature.image_alt || feature.title} fill
                                    sizes={places.length ? '(max-width: 760px) 90vw, (max-width: 1400px) 55vw, 710px' : '(max-width: 1400px) 92vw, 1250px'} />}
                                <div className={styles.featureCopy}>
                                    <p className={styles.featureKicker}>Destination guide</p>
                                    <h3>{feature.title}</h3>
                                    {feature.summary && <p className={styles.featureSummary}>{feature.summary}</p>}
                                </div>
                                <span className={styles.featureArrow}><ArrowUpRight size={20} aria-hidden="true" /></span>
                            </Link>

                            {places.length > 0 && (
                                <div className={styles.index}>
                                    <p className={styles.indexLabel}><span aria-hidden="true" />More places to explore</p>
                                    <ul className={styles.places} aria-label="More Sri Lanka destinations">
                                        {places.map(place => (
                                            <li key={place.slug}>
                                                <Link className={styles.row} href={slugPath(place.kind, place.slug)} aria-label={'Explore ' + place.title}>
                                                    <span className={styles.thumbnail}>
                                                        {place.image_url?.trim()
                                                            ? <Image src={place.image_url} alt={place.image_alt || place.title} fill sizes="64px" />
                                                            : <MapPin size={17} aria-hidden="true" />}
                                                    </span>
                                                    <div className={styles.placeCopy}>
                                                        <h3>{place.title}</h3>
                                                        {place.summary && <p>{place.summary}</p>}
                                                    </div>
                                                    <ArrowUpRight className={styles.rowArrow} size={17} aria-hidden="true" />
                                                </Link>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className={styles.empty}>
                            <MapPin size={22} aria-hidden="true" />
                            <p>Not sure where to go? Our local team can help you choose a place to start.</p>
                            <Link href="/contact">Ask our team <ArrowUpRight size={16} aria-hidden="true" /></Link>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
