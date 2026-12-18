'use client';
export default function ErrorPage({ reset }: {
    reset: () => void;
}) { return <main className="auth-card"><h1>Operations could not be loaded.</h1><p>Check your session and database connection, then try again.</p><button className="button" onClick={reset}>Try again</button></main>; }
