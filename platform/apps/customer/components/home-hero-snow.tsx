'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Snowflake } from 'lucide-react';
import styles from './home-hero.module.css';

const pausedKey = 'mahimaps:home-snow-paused';

// The first sixteen flakes span the frame so phones can use a lighter flurry.
const flurry = [
    [4, 2, 13], [10, 4, 28], [16, 3, -17], [23, 2, 14],
    [29, 5, 22], [35, 2, -12], [41, 3, 16], [47, 2, 18],
    [53, 4, -24], [59, 3, 16], [65, 2, 18], [71, 4, 27],
    [77, 3, -18], [83, 5, 24], [90, 2, -16], [96, 3, -20],
    [7, 3, 16], [13, 2, 13], [21, 5, -21], [31, 3, 24],
    [38, 4, -10], [46, 3, 16], [57, 3, 24], [63, 5, -22],
    [73, 2, 11], [80, 4, -29], [86, 3, 20], [92, 3, -16],
] as const;

const flakes = flurry.map(([x, size, drift], index) => {
    const duration = 7600 + (index * 761) % 6250;
    const phase = ((index * 37 + 7) % 100) / 100;
    return {
        x,
        style: {
            '--snow-x': `${x}%`,
            '--snow-size': `${size}px`,
            '--snow-bend': `${drift * .22 - 5}px`,
            '--snow-drift': `${drift}px`,
            '--snow-opacity': .62 + (index % 4) * .11,
            '--snow-delay': `-${Math.round(duration * phase)}ms`,
            '--snow-duration': `${duration}ms`,
        } as CSSProperties,
    };
});

export function HomeHeroSnow() {
    const layer = useRef<HTMLDivElement>(null);
    const [ready, setReady] = useState(false);
    const [inView, setInView] = useState(false);
    const [pageVisible, setPageVisible] = useState(false);
    const [paused, setPaused] = useState(false);

    useEffect(() => {
        const scene = layer.current?.parentElement;
        if (!scene) return;
        const updatePageVisibility = () => setPageVisible(!document.hidden);
        const frame = requestAnimationFrame(() => {
            try { setPaused(sessionStorage.getItem(pausedKey) === '1'); } catch { /* This page still has a working toggle. */ }
            if (typeof IntersectionObserver === 'undefined') setInView(true);
            updatePageVisibility();
            setReady(true);
        });
        const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(([entry]) => {
            setInView(entry.intersectionRatio > 0);
        }, { threshold: [0, .01] });
        observer?.observe(scene);
        document.addEventListener('visibilitychange', updatePageVisibility);
        return () => {
            cancelAnimationFrame(frame);
            observer?.disconnect();
            document.removeEventListener('visibilitychange', updatePageVisibility);
        };
    }, []);

    const action = paused ? 'Resume snowfall' : 'Pause snowfall';
    return (
        <>
            <div ref={layer} aria-hidden="true" data-home-snow="" data-ready={ready}
                data-running={ready && inView && pageVisible && !paused} className={styles.snow}>
                {flakes.map(({ x, style }) => <span key={x} className={styles.snowFlake} style={style}/>)}
            </div>
            {ready && <button type="button" className={styles.snowToggle} aria-label={action} title={action}
                data-user-paused={paused} onClick={() => {
                    const next = !paused;
                    setPaused(next);
                    try {
                        if (next) sessionStorage.setItem(pausedKey, '1');
                        else sessionStorage.removeItem(pausedKey);
                    } catch { /* Session storage is optional. */ }
                }}>
                <span className={styles.snowGlyph} aria-hidden="true"><Snowflake size={15} strokeWidth={1.8}/></span>
            </button>}
        </>
    );
}
