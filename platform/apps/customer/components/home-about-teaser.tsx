import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import styles from './home-about-teaser.module.css';

export function HomeAboutTeaser() {
    return (
        <section className="section" id="home-about" aria-labelledby="home-about-title">
            <div className="container">
                <div className={styles.editorial}>
                    <div className={styles.copy}>
                        <p className="eyebrow">About us</p>
                        <h2 id="home-about-title">Travel Sri Lanka with people who know it.</h2>
                        <p className={styles.intro}>MahiMaps is a Sri Lankan travel team. We bring local road knowledge to your plans and work out the details with you, so the journey feels like yours.</p>
                        <Link className={styles.cta} href="/about">
                            About MahiMaps <ArrowUpRight size={18} aria-hidden="true" />
                        </Link>
                    </div>
                    <Image
                        className={styles.photo}
                        src="/assets/images/about-story-beach-net.webp"
                        alt="Four people pulling a line on a beach in front of breaking waves"
                        width={1280}
                        height={853}
                        sizes="(max-width: 760px) 94vw, (max-width: 1440px) 53vw, 700px"
                    />
                </div>
            </div>
        </section>
    );
}
