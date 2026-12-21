import Image from 'next/image';
import { HeroVideo } from './hero-video';
import { HomeHeroSnow } from './home-hero-snow';
import { defaultHomeHeroPoster, resolveHomeHeroPoster } from './home-hero-media';
import { QuickRequest } from './quick-request';
import styles from './home-hero.module.css';

export function HomeHero({ title, description, image }: { title: string; description: string; image: string }) {
    const poster = resolveHomeHeroPoster(image);
    return (
        <section className={'home-arrival ' + styles.arrival} data-phone-hero="home" aria-labelledby="home-arrival-title">
            <div className={'home-arrival-scene ' + styles.scene}>
                <Image src={poster} alt={poster === defaultHomeHeroPoster ? "Palm trees beside the ocean" : ""} fill priority sizes="(max-width: 740px) 96vw, 92vw"/>
                <HeroVideo poster={poster}/>
                <HomeHeroSnow/>
                <div className={styles.copy}>
                    <h1 id="home-arrival-title">{title === 'Share the Ride. Explore Sri Lanka.'
                        ? <>{'Share the Ride. '}<br/>Explore Sri Lanka.</>
                        : title}</h1>
                    <p>{description}</p>
                </div>
                <QuickRequest compact/>
            </div>
        </section>
    );
}
