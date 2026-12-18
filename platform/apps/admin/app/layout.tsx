export const dynamic='force-dynamic';
import localFont from 'next/font/local';
import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: { default: 'MahiMaps Operations', template: '%s | MahiMaps Operations' }, robots: { index: false, follow: false } };
const manrope = localFont({ src: '../../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2', display: 'swap', variable: '--font-manrope' });
export default function Layout({ children }: {
    children: React.ReactNode;
}) { return <html lang="en"><body className={manrope.className}>{children}</body></html>; }
