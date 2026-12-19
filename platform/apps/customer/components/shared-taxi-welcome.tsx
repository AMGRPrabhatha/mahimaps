'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Check, X } from 'lucide-react';

const welcomeDelay = 5_000;
const dismissalKey = 'mahimaps:shared-taxi-welcome';
const formInteraction = 'form, input, select, textarea, [contenteditable="true"], [contenteditable="plaintext-only"]';
const benefits = ['Share the cost with travellers going your way', 'Flexible pickup locations', 'Review your personal quote before confirming'];

function hasDismissed() {
    try { return sessionStorage.getItem(dismissalKey) !== null; } catch { return false; }
}

function isFormAnchor() {
    const hash = window.location.hash;
    if (!hash) return false;
    try {
        const destination = document.getElementById(decodeURIComponent(hash.slice(1)));
        return hash === '#request' || !!destination && (destination.matches(formInteraction) || !!destination.querySelector('form'));
    } catch { return false; }
}

export function SharedTaxiWelcome() {
    const dialog = useRef<HTMLDialogElement>(null);
    const dismissed = useRef(false);
    const release = useRef<((returnFocus: boolean) => void) | null>(null);
    const pathname = usePathname();

    useEffect(() => {
        if (/^\/(?:account|login|auth)(?:\/|$)/.test(pathname) || dismissed.current || hasDismissed() || isFormAnchor()) return;
        const element = dialog.current;
        if (!element || typeof element.showModal !== 'function') return;
        let editing = document.activeElement instanceof Element && !!document.activeElement.closest(formInteraction);
        const protectForm = (event: Event) => {
            if (event.target instanceof Element && event.target.closest(formInteraction)) editing = true;
        };
        document.addEventListener('focusin', protectForm);
        document.addEventListener('pointerdown', protectForm, true);
        const timer = window.setTimeout(() => {
            const active = document.activeElement;
            const busy = active instanceof Element && !!active.closest('a, button, ' + formInteraction);
            if (editing || busy || dismissed.current || hasDismissed() || isFormAnchor() || !element.isConnected
                || document.visibilityState !== 'visible' || document.querySelector('dialog[open], .site-header .menu-button[aria-expanded="true"]')) return;
            const overflow = document.body.style.overflow;
            element.showModal();
            document.body.style.overflow = 'hidden';
            release.current = (returnFocus) => {
                release.current = null;
                if (element.open) element.close();
                document.body.style.overflow = overflow;
                if (returnFocus && active instanceof HTMLElement && active.isConnected) active.focus({ preventScroll: true });
            };
        }, welcomeDelay);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('focusin', protectForm);
            document.removeEventListener('pointerdown', protectForm, true);
            release.current?.(false);
        };
    }, [pathname]);

    function dismiss(returnFocus = true) {
        dismissed.current = true;
        try { sessionStorage.setItem(dismissalKey, 'dismissed'); } catch { /* Keep this visit dismissed in memory. */ }
        release.current?.(returnFocus);
    }

    return (
        <dialog ref={dialog} className="shared-welcome" aria-labelledby="shared-welcome-title" aria-describedby="shared-welcome-description"
            onCancel={event => { event.preventDefault(); dismiss(); }}
            onClick={event => {
                if (event.target !== event.currentTarget) return;
                const box = event.currentTarget.getBoundingClientRect();
                if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismiss();
            }}>
            <button type="button" className="welcome-close" aria-label="Close Shared Taxi introduction" onClick={() => dismiss()}><span className="welcome-close-icon" aria-hidden="true"><X size={16} /></span></button>
            <div className="welcome-layout">
                <div className="welcome-photo">
                    <Image src="/assets/images/galle-fort-hero.jpg" alt="The historic ramparts of Galle Fort" fill sizes="(max-width:700px) 90vw, 300px" />
                    <span>Good journeys are better shared.</span>
                </div>
                <div className="welcome-copy">
                    <p className="welcome-kicker">MahiMaps Shared Taxi</p>
                    <h2 id="shared-welcome-title">Share the ride.<br />See more of Sri Lanka.</h2>
                    <p id="shared-welcome-description">Going the same way? Share a vehicle and the journey cost. Tell us your plans and our local team will arrange the details.</p>
                    <ul className="welcome-benefits">{benefits.map(text => <li key={text}><Check size={14} aria-hidden="true" /><span>{text}</span></li>)}</ul>
                    <div className="welcome-actions">
                        <Link href="/shared-taxi#request" className="button gold" onClick={() => dismiss(false)}>Request a Shared Taxi <ArrowUpRight size={16} aria-hidden="true" /></Link>
                        <Link href="/shared-taxi" className="text-link" onClick={() => dismiss(false)}>How it works <ArrowUpRight size={14} aria-hidden="true" /></Link>
                    </div>
                    <p className="welcome-note">Your booking is confirmed only after you accept a quotation.</p>
                </div>
            </div>
        </dialog>
    );
}
