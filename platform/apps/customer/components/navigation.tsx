'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Menu, UserRound, X } from 'lucide-react';
import { GlassNavbar } from './glass';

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
    const open = openFor === path && openFor !== null;
    const header = useRef<HTMLElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const scroll = () => setScrolled(window.scrollY > 24);
        const compact = window.matchMedia('(max-width: 1100px)');
        const reset = () => setOpenFor(null);
        const closeOnWideScreen = () => { if (!compact.matches) reset(); };
        scroll();
        window.addEventListener('scroll', scroll, { passive: true });
        window.addEventListener('popstate', reset);
        compact.addEventListener('change', closeOnWideScreen);
        return () => {
            window.removeEventListener('scroll', scroll);
            window.removeEventListener('popstate', reset);
            compact.removeEventListener('change', closeOnWideScreen);
        };
    }, []);

    useEffect(() => {
        if (!open) return;
        const leave = (event: FocusEvent) => {
            if (event.target instanceof Node && !header.current?.contains(event.target)) setOpenFor(null);
        };
        document.addEventListener('focusin', leave);
        return () => document.removeEventListener('focusin', leave);
    }, [open]);

    function close(returnFocus = false) {
        setOpenFor(null);
        if (returnFocus) toggle.current?.focus({ preventScroll: true });
    }

    return (
        <header ref={header} className={'site-header' + (scrolled ? ' is-scrolled' : '')} onKeyDown={event => {
            if (open && event.key === 'Escape') { event.preventDefault(); close(true); }
        }}>
            {open && <div className="mobile-nav-backdrop" aria-hidden="true" onClick={() => close(true)} />}
            <GlassNavbar className="nav-row">
                <Link className="brand" href="/" aria-label="MahiMaps home" onClick={() => close()}><img src="/assets/images/mahi-logo.webp" alt="MahiMaps" width="104" height="52" /></Link>
                <nav className="nav-links" aria-label="Main navigation">
                    {links.map(([url, label]) => <Link href={url} key={url} className={url === '/shared-taxi' ? 'prominent' : ''} aria-current={path === url ? 'page' : undefined}>{label}</Link>)}
                </nav>
                <div className="nav-actions">
                    <Link href="/login" className="account-link"><UserRound size={17} /><span>My account</span></Link>
                    <Link className="button small" href="/shared-taxi#request">Request a taxi <ArrowUpRight size={16} /></Link>
                    <Link href="/shared-taxi" className="mobile-shared" aria-current={path === '/shared-taxi' ? 'page' : undefined} onClick={() => close()}>Shared Taxi</Link>
                    <button ref={toggle} type="button" className="menu-button" aria-expanded={open} aria-controls="mobile-navigation" aria-label={open ? 'Close navigation' : 'Open navigation'} onClick={() => open ? close() : setOpenFor(path)}>
                        {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
                    </button>
                </div>
                <nav id="mobile-navigation" className="mobile-menu glass-panel" aria-label="Mobile navigation" hidden={!open}>
                    <p className="mobile-menu-label" aria-hidden="true">Menu</p>
                    <ul className="mobile-menu-links">
                        {mobileLinks.map(([url, label]) => {
                            const exact = path === url;
                            const section = !exact && url !== '/' && !!path?.startsWith(url + '/');
                            return <li key={url}><Link href={url} aria-current={exact ? 'page' : section ? 'location' : undefined} onClick={() => close(exact)}>{label}</Link></li>;
                        })}
                    </ul>
                    <div className="mobile-menu-action"><Link className="button" href="/shared-taxi#request" onClick={() => close()}>Request a Shared Taxi <ArrowUpRight size={17} aria-hidden="true" /></Link></div>
                </nav>
            </GlassNavbar>
        </header>
    );
}
