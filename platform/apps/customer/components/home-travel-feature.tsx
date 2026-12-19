import Link from 'next/link';
import { ArrowUpRight, MapPin, UsersRound } from 'lucide-react';
import styles from './home-travel-feature.module.css';

export function HomeTravelFeature({ title, description }: { title: string; description: string }) {
    return (
        <section className="section services-section" aria-labelledby="home-travel-feature-title" id="why-travel-with-us">
            <div className="container">
                <header className={styles.heading}>
                    <p className="eyebrow">Why travel with us</p>
                    <h2 id="home-travel-feature-title">{title}</h2>
                    <p className={styles.description}>{description}</p>
                </header>
                <div className={styles.pair}>
                    <Link className={styles.planning} href="/how-it-works" aria-label="How we arrange it">
                        <svg className={styles.route} viewBox="0 0 650 430" fill="none" aria-hidden="true" focusable="false">
                            <path strokeWidth="46" d="M-35 340h173c128 0 124-151 248-151h109c78 0 91-111 188-111" />
                            <path className={styles.routeDash} strokeWidth="5" d="M-35 340h173c128 0 124-151 248-151h109c78 0 91-111 188-111" />
                            <circle cx="137" cy="339" r="14" strokeWidth="5" />
                            <circle cx="387" cy="189" r="18" strokeWidth="5" />
                        </svg>
                        <h3>Real people. Personal plans.</h3>
                        <div className={styles.action}>
                            <span className={styles.icon}><MapPin size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                            <div><strong>How we arrange it</strong><span>Plan pickups, timing and space for your group with our local team.</span></div>
                            <span className={styles.arrow}><ArrowUpRight size={20} aria-hidden="true" /></span>
                        </div>
                    </Link>
                    <Link className={styles.shared} href="/shared-taxi" aria-label="Explore Shared Taxi">
                        <h3>A little company. A shared cost.</h3>
                        <div className={styles.action}>
                            <span className={styles.icon}><UsersRound size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                            <div><strong>Explore Shared Taxi</strong><span>Share when routes match, with your own quotation and booking.</span></div>
                            <span className={styles.arrow}><ArrowUpRight size={20} aria-hidden="true" /></span>
                        </div>
                    </Link>
                </div>
            </div>
        </section>
    );
}
