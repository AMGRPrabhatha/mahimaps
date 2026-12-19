import Link from 'next/link';
import { ArrowUpRight, MapPin, MessagesSquare, UsersRound } from 'lucide-react';
import styles from './home-travel-feature.module.css';

const benefits = [
    {
        Icon: MessagesSquare,
        title: 'Real people. Personal plans.',
        description: 'Speak with a local team that plans the journey around what matters to you.',
    },
    {
        Icon: UsersRound,
        title: 'A little company. A shared cost.',
        description: 'When travel plans match, you can share the journey and still get your own quotation and booking.',
    },
    {
        Icon: MapPin,
        title: 'More room for your plans.',
        description: 'Tell us about your pickup, timing and who’s coming so we can suggest a journey that fits.',
    },
] as const;

export function HomeTravelFeature({ title, description }: { title: string; description: string }) {
    return (
        <section id="why-travel-with-us" className="section services-section" aria-labelledby="home-travel-feature-title">
            <div className="container">
                <div className={styles.board}>
                    <div className={styles.content}>
                        <div className={styles.lead}>
                            <p className={styles.kicker}><span aria-hidden="true" />Why travel with us</p>
                            <h2 id="home-travel-feature-title">{title}</h2>
                            <p className={styles.intro}>{description}</p>
                        </div>
                        <ul className={styles.benefits}>
                            {benefits.map(({ Icon, title, description }) => (
                                <li key={title}>
                                    <span className={styles.icon}><Icon size={19} strokeWidth={1.8} aria-hidden="true" /></span>
                                    <div>
                                        <h3>{title}</h3>
                                        <p>{description}</p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className={styles.ribbon}>
                        <svg className={styles.route} viewBox="0 0 630 98" fill="none" aria-hidden="true" focusable="false">
                            <path d="M24 72h109c61 0 60-47 122-47h78c57 0 67 48 121 48h153" />
                            <path className={styles.routeDash} d="M24 43h116c58 0 67 31 113 31h72c56 0 68-51 122-51h152" />
                            <circle cx="27" cy="72" r="7" />
                            <circle cx="334" cy="25" r="6" />
                            <path d="m589 16 8 7-8 7m-77 37 8 6-8 6" />
                        </svg>
                        <Link className={styles.cta} href="/how-it-works">
                            How we arrange it <ArrowUpRight size={17} aria-hidden="true" />
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    );
}
