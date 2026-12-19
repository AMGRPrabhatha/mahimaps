'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Menu, UserRound, X } from 'lucide-react';
import styles from './home-navigation.module.css';
import lens from './home-lens.module.css';

const links = [
    ['/', 'Home'], ['/shared-taxi', 'Shared Taxi'], ['/private-transfers', 'Transfers'],
    ['/tours', 'Tours'], ['/destinations', 'Destinations'], ['/about', 'About Us'],
    ['/vehicles', 'Vehicles'], ['/gallery', 'Gallery'], ['/contact', 'Contact Us'],
] as const;
const mobileLinks = [...links, ['/login', 'My account']] as const;

export function Navigation() {
    const path = usePathname();
    const [openFor, setOpenFor] = useState<string | null>(null);
    const [scrolled, setScrolled] = useState(false);
    const [pastHomeHero, setPastHomeHero] = useState(false);
    const isHome = path === '/';
    const open = openFor === path && openFor !== null;
    const toggle = useRef<HTMLButtonElement>(null);
    const modal = useRef<HTMLDialogElement>(null);
    const closeButton = useRef<HTMLButtonElement>(null);
    const release = useRef<((returnFocus?: boolean) => void) | null>(null);

    useEffect(() => {
        const compact = window.matchMedia('(max-width: 1100px)');
        const scroll = () => setScrolled(!compact.matches && window.scrollY > 24);
        const reset = () => setOpenFor(null);
        const updateLayout = () => { scroll(); if (!compact.matches) reset(); };
        scroll();
        window.addEventListener('scroll', scroll, { passive: true });
        window.addEventListener('popstate', reset);
        compact.addEventListener('change', updateLayout);
        return () => {
            window.removeEventListener('scroll', scroll);
            window.removeEventListener('popstate', reset);
            compact.removeEventListener('change', updateLayout);
        };
    }, []);

    useEffect(() => {
        if (!isHome) return;
        const scene = document.querySelector('.home-arrival-scene');
        if (!scene) return;
        const threshold = 105;
        const sync = () => setPastHomeHero(scene.getBoundingClientRect().bottom < threshold);
        const observer = new IntersectionObserver(sync, { rootMargin: '-' + threshold + 'px 0px 0px 0px' });
        sync();
        observer.observe(scene);
        return () => observer.disconnect();
    }, [isHome]);

    useEffect(() => {
        const drawer = modal.current;
        if (!open || !drawer) return;
        const root = document.documentElement.style;
        const body = document.body.style;
        const rootOverflow = root.overflow;
        const bodyOverflow = body.overflow;

        drawer.showModal();
        closeButton.current?.focus({ preventScroll: true });
        root.overflow = 'hidden';
        body.overflow = 'hidden';

        const restore = (returnFocus = false) => {
            if (release.current !== restore) return;
            release.current = null;
            root.overflow = rootOverflow;
            body.overflow = bodyOverflow;
            if (drawer.open) drawer.close();
            if (returnFocus) toggle.current?.focus({ preventScroll: true });
        };
        release.current = restore;
        return () => restore();
    }, [open]);

    function close(returnFocus = false) {
        release.current?.(returnFocus);
        setOpenFor(null);
    }

    return (
        <header className={'site-header' + (scrolled ? ' is-scrolled' : '') + (isHome ? ' ' + styles.home + (pastHomeHero ? ' ' + styles.pastHero : '') : '')}>
            <div className={'nav-row' + (isHome ? ' ' + lens.lens : '')}>
                <Link className="brand" href="/" aria-label="MahiMaps home" onClick={() => close()}><img src="/assets/images/mahi-logo.webp" alt="MahiMaps" width="104" height="52" /></Link>
                <nav className="nav-links" aria-label="Main navigation">
                    {links.map(([url, label]) => <Link href={url} key={url} className={url === '/shared-taxi' ? 'prominent' : ''} aria-current={path === url ? 'page' : undefined}>{label}</Link>)}
                </nav>
                <div className="nav-actions">
                    <Link href="/login" className="account-link" aria-label="My account"><UserRound size={17} aria-hidden="true" /><span>My account</span></Link>
                    <Link className="button small" href="/shared-taxi#request"><span>Request a taxi</span> {isHome ? <span className={lens.arrow} aria-hidden="true"><ArrowUpRight size={16}/></span> : <ArrowUpRight size={16} aria-hidden="true"/>}</Link>
                    <Link href="/shared-taxi" className="mobile-shared" aria-current={path === '/shared-taxi' ? 'page' : undefined} onClick={() => close()}>Shared Taxi</Link>
                    <button ref={toggle} type="button" className="menu-button" aria-haspopup="dialog" aria-expanded={open} aria-controls="mobile-navigation" aria-label={open ? 'Close navigation' : 'Open navigation'} onClick={() => open ? close() : setOpenFor(path)}>
                        {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
                    </button>
                </div>
                <dialog ref={modal} id="mobile-navigation" className="mobile-menu" aria-label="MahiMaps menu"
                    onCancel={event => { event.preventDefault(); close(true); }}
                    onClick={event => {
                        if (event.target !== event.currentTarget) return;
                        const rect = event.currentTarget.getBoundingClientRect();
                        if (event.clientX < rect.left || event.clientX > rect.right
                            || event.clientY < rect.top || event.clientY > rect.bottom) close(true);
                    }}>
                    <div className="mobile-menu-top">
                        <Link className="mobile-menu-brand" href="/" aria-label="MahiMaps home" onClick={() => close(path === '/')}><img src="/assets/images/mahi-logo.webp" alt="MahiMaps" width="104" height="52" /></Link>
                        <button ref={closeButton} type="button" className="mobile-menu-close" aria-label="Close navigation" onClick={() => close(true)}>
                            <X size={22} aria-hidden="true" />
                        </button>
                    </div>
                    <nav className="mobile-menu-content" aria-label="Mobile navigation">
                        <ul className="mobile-menu-links">
                            {mobileLinks.map(([url, label]) => {
                                const exact = path === url;
                                const section = !exact && url !== '/' && !!path?.startsWith(url + '/');
                                return <li key={url}><Link href={url} aria-current={exact ? 'page' : section ? 'location' : undefined} onClick={() => close(exact)}>{label}</Link></li>;
                            })}
                        </ul>
                        <div className="mobile-menu-action"><Link className="button" href="/shared-taxi#request" onClick={() => close()}>Request a Shared Taxi <ArrowUpRight size={17} aria-hidden="true" /></Link></div>
                    </nav>
                </dialog>
            </div>
        </header>
    );
}
