'use client';
export default function ErrorPage({ reset }: {
    reset: () => void;
}) { return <section className="progress-error"><h1 style={{ fontSize: '2rem' }}>We couldn’t load this page.</h1><p>Please try again, or contact MahiMaps for help with your journey.</p><button className="button" onClick={reset}>Try again</button></section>; }
