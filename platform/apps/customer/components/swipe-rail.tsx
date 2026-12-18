'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

type SwipeRailProps = {
    children: ReactNode;
    label: string;
    className?: string;
    variant?: 'cards' | 'compact' | 'media' | 'vehicles';
    railRef?: RefObject<HTMLDivElement | null>;
    resetKey?: string;
};

function scrollMotion(): ScrollBehavior {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
}

export function moveRail(rail: HTMLDivElement | null, direction: number) {
    if (!rail) return;
    const [first, next] = Array.from(rail.children, child => child.getBoundingClientRect());
    const distance = first && next ? next.left - first.left : rail.clientWidth;
    rail.scrollBy({ left: direction * distance, behavior: scrollMotion() });
}

/** The supplied desktop class stays in control unless the phone styles call for a swipe rail. */
export function SwipeRail({ children, label, className, variant = 'cards', railRef, resetKey }: SwipeRailProps) {
    const localRef = useRef<HTMLDivElement>(null);
    const ref = railRef ?? localRef;
    const [canScroll, setCanScroll] = useState(false);

    useEffect(() => {
        const rail = ref.current;
        if (!rail) return;
        const measure = () => setCanScroll(rail.children.length > 1 && rail.scrollWidth - rail.clientWidth > 2);
        const observer = new ResizeObserver(measure);
        observer.observe(rail);
        for (const child of rail.children) observer.observe(child);
        measure();
        return () => observer.disconnect();
    }, [children, ref]);

    useEffect(() => {
        if (resetKey !== undefined) ref.current?.scrollTo({ left: 0, behavior: 'instant' });
    }, [ref, resetKey]);

    function handleKey(event: KeyboardEvent<HTMLDivElement>) {
        if (!canScroll || event.target !== event.currentTarget) return;
        const rail = event.currentTarget;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            moveRail(rail, event.key === 'ArrowLeft' ? -1 : 1);
        } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            rail.scrollTo({ left: event.key === 'Home' ? 0 : rail.scrollWidth, behavior: scrollMotion() });
        }
    }

    return (
        <div
            ref={ref}
            className={className}
            data-mobile-rail={variant}
            role={canScroll ? 'region' : undefined}
            aria-label={canScroll ? label : undefined}
            tabIndex={canScroll ? 0 : undefined}
            onKeyDown={handleKey}
        >
            {children}
        </div>
    );
}
