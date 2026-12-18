'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ArrowUpRight, Cog, Luggage, UsersRound } from 'lucide-react';
import { GlassTabs } from './glass';
import { SwipeRail } from './swipe-rail';
import styles from './vehicle-cards.module.css';

type Vehicle = {
    id: string;
    name: string;
    image: string;
    tag: string;
    seats: string;
    bags: string;
    transmission: string;
    bestFor: string;
};

export function Vehicles({ items }: { items: Vehicle[] }) {
    const [category, setCategory] = useState('All');
    const categories = ['All', ...new Set(items.map(vehicle => vehicle.tag))];
    const vehicles = items.filter(vehicle => category === 'All' || vehicle.tag === category);

    return (
        <>
            <GlassTabs aria-label="Filter vehicle categories">
                {categories.map(item => (
                    <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>
                        {item}
                    </button>
                ))}
            </GlassTabs>
            <SwipeRail className={styles.grid} variant="vehicles" label="Vehicle categories" resetKey={category}>
                {vehicles.map(vehicle => (
                    <article className={styles.card} key={vehicle.id}>
                        <div className={styles.media}>
                            <Image
                                src={vehicle.image}
                                alt={vehicle.name}
                                fill
                                sizes="(max-width: 600px) 25vw, (max-width: 959px) calc(50vw - 32px), (max-width: 1400px) calc(25vw - 32px), 320px"
                                className={vehicle.id === 'high-roof' ? styles.highRoof : undefined}
                            />
                        </div>
                        <div className={styles.body}>
                            <div className={styles.copy}>
                                <p className={styles.category}>{vehicle.tag}</p>
                                <h2>{vehicle.name}</h2>
                                <p className={styles.description}>{vehicle.bestFor}</p>
                            </div>
                            <div className={styles.footer}>
                                <ul className={styles.specs} role="list" aria-label="Vehicle specifications">
                                    <li><UsersRound size={16} aria-hidden="true" />{vehicle.seats}</li>
                                    <li><Luggage size={16} aria-hidden="true" />{vehicle.bags}</li>
                                    <li><Cog size={16} aria-hidden="true" />{vehicle.transmission}</li>
                                </ul>
                                <a className={styles.cta} href="#booking" aria-label={`Request transfer for ${vehicle.name}`}>
                                    Request transfer <ArrowUpRight size={16} aria-hidden="true" />
                                </a>
                            </div>
                        </div>
                    </article>
                ))}
            </SwipeRail>
        </>
    );
}
