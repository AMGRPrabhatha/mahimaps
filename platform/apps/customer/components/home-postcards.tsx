import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import styles from './home-postcards.module.css';

type Postcard = { id: string; url: string; alt: string; title: string };

export function HomePostcards({ title, photos }: { title: string; photos: Postcard[] }) {
    const postcards = photos.slice(0, 5);

    return (
        <section className="section" id="home-postcards" aria-labelledby="home-postcards-title">
            <div className="container">
                <div className="section-heading">
                    <div>
                        <p className="eyebrow">POSTCARDS FROM THE ISLAND</p>
                        <h2 id="home-postcards-title">{title}</h2>
                    </div>
                    <Link className="text-link" href="/gallery">View full gallery<ArrowUpRight size={16} aria-hidden="true"/></Link>
                </div>
                {postcards.length > 0 && (
                    <ul className={styles.mosaic} data-count={postcards.length} aria-label="Travel gallery preview" role="list">
                        {postcards.map((photo, index) => {
                            const captionId = 'home-postcard-caption-' + index;
                            return (
                                <li key={photo.id}>
                                    <Link href="/gallery" className={styles.postcard} aria-labelledby={captionId}>
                                        <Image
                                            src={photo.url}
                                            alt={photo.alt === photo.title ? '' : photo.alt}
                                            fill
                                            sizes={index === 0 ? '(max-width: 680px) 100vw, 44vw' : '(max-width: 680px) 50vw, 33vw'}
                                        />
                                        <span className={styles.caption}>
                                            <span id={captionId}>{photo.title}</span>
                                            <ArrowUpRight size={13} aria-hidden="true"/>
                                        </span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </section>
    );
}
