import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import styles from './home-postcards.module.css';

type Postcard = { id: string; url: string; alt: string; title: string };

function postcardSizes(count: number, index: number) {
    const wideOnPhone = count === 1 || (count >= 3 && index === 0)
        || ((count === 4 || count === 6) && index === 3);
    const desktopWidth = count < 4 ? Math.ceil(100 / count)
        : ((count === 5 && index === 0) || (count === 6 && (index === 2 || index === 3))) ? 50 : 25;
    return `(max-width: 740px) ${wideOnPhone ? 100 : 50}vw, ${desktopWidth}vw`;
}

export function HomePostcards({ title, photos }: { title: string; photos: Postcard[] }) {
    const postcards = photos.slice(0, 6);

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
            </div>
            {postcards.length > 0 && (
                <ul className={styles.wall} data-count={postcards.length} aria-label="Travel gallery preview" role="list">
                    {postcards.map((photo, index) => {
                        const captionId = 'home-postcard-caption-' + index;
                        return (
                            <li key={photo.id}>
                                <Link href="/gallery" className={styles.postcard} aria-labelledby={captionId}>
                                    <Image
                                        src={photo.url}
                                        alt={photo.alt && photo.alt !== photo.title ? photo.alt : ''}
                                        fill
                                        sizes={postcardSizes(postcards.length, index)}
                                    />
                                    <span className={styles.caption} id={captionId}>{photo.title}</span>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
