import type { CSSProperties } from 'react';
import styles from './home-hero.module.css';

// The first sixteen flakes are spaced across the whole frame so mobile can use fewer.
const flurry = [
    [4, 3, 2, 13], [10, 34, 4, 28], [16, 13, 3, -17], [23, 44, 2, 14],
    [29, 6, 5, 22], [35, 27, 2, -12], [41, -12, 3, 16], [47, 16, 2, 18],
    [53, 39, 4, -24], [59, 4, 3, 16], [65, 23, 2, 18], [71, 45, 4, 27],
    [77, -8, 3, -18], [83, 15, 5, 24], [90, 28, 2, -16], [96, 2, 3, -20],
    [7, 24, 3, 16], [13, -9, 2, 13], [21, 16, 5, -21], [31, 47, 3, 24],
    [38, 11, 4, -10], [46, 36, 3, 16], [57, 19, 3, 24], [63, -6, 5, -22],
    [73, 2, 2, 11], [80, 27, 4, -29], [86, 43, 3, 20], [92, 16, 3, -16],
] as const;

export function HomeHeroSnow() {
    return (
        <div aria-hidden="true" data-home-snow="" className={styles.snow}>
            {flurry.map(([x, start, size, drift], index) => {
                const travel = 41 + (index % 6) * 4;
                return <span key={x} className={styles.snowFlake} style={{
                    '--snow-x': `${x}%`,
                    '--snow-start': `${start}%`,
                    '--snow-middle': `${start + travel * .54}%`,
                    '--snow-end': `${start + travel}%`,
                    '--snow-size': `${size}px`,
                    '--snow-bend': `${drift * .22 - 5}px`,
                    '--snow-drift': `${drift}px`,
                    '--snow-opacity': .57 + (index % 4) * .12,
                    '--snow-delay': `${(index * 113) % 490}ms`,
                    '--snow-duration': `${3660 + (index % 5) * 145}ms`,
                } as CSSProperties}/>;
            })}
        </div>
    );
}
