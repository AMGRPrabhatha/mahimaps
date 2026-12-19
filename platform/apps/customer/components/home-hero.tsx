import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { HeroVideo } from './hero-video';
import { QuickRequest } from './quick-request';
import styles from './home-hero.module.css';

export function HomeHero({ title, description, image }: { title: string; description: string; image: string }) {
    return (
        <section className={'container home-arrival ' + styles.arrival} aria-labelledby="home-arrival-title">
            <div className={'home-arrival-scene ' + styles.scene}>
                <Image src={image} alt="Surfing at sunset on the Sri Lankan coast" fill priority sizes="(max-width: 1400px) 100vw, 1320px"/>
                <HeroVideo poster={image}/>
                <div className={styles.copy}>
                    <h1 id="home-arrival-title">{title === 'Share the Ride. Explore Sri Lanka.'
                        ? <>{'Share the Ride. '}<br/>Explore Sri Lanka.</>
                        : title}</h1>
                    <p>{description}</p>
                    <a className={styles.action} href="#home-quick-request">Request a Shared Taxi <ArrowUpRight size={17} aria-hidden="true"/></a>
                </div>
            </div>
            <QuickRequest compact/>
        </section>
    );
}
