'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { customerReturnPath, customerSignInPath } from '@mahimaps/core/customer-onboarding.ts';
import { customerFullNameSchema } from '@mahimaps/core/validation.ts';

export function CustomerNameForm({ next }: { next: string }) {
    const [name, setName] = useState('');
    const [fieldError, setFieldError] = useState('');
    const [submitError, setSubmitError] = useState('');
    const [busy, setBusy] = useState(false);
    const [ready, setReady] = useState(false);
    useEffect(() => { setReady(true); }, []);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!ready || busy) return;
        setFieldError('');
        setSubmitError('');
        const result = customerFullNameSchema.safeParse(name);
        if (!result.success) {
            setFieldError(result.error.issues[0].message);
            return;
        }
        setBusy(true);
        try {
            const response = await fetch('/api/account/complete-profile', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ full_name: result.data }),
            });
            if (!response.ok) {
                if (response.status === 401) {
                    location.assign(customerSignInPath(next));
                    return;
                }
                setSubmitError('We couldn’t save your name. Try again; any journey draft is safe in this tab.');
                return;
            }
            location.replace(customerReturnPath(next));
        } catch {
            setSubmitError('We couldn’t save your name. Check your connection and try again.');
        } finally {
            setBusy(false);
        }
    }

    return <section className="auth-card" aria-labelledby="customer-name-heading">
        <p className="eyebrow">ONE LAST STEP</p>
        <h1 id="customer-name-heading">Add your full name</h1>
        <p>We’ll use your name for your bookings. No phone number is needed.</p>
        <form method="post" onSubmit={save} noValidate aria-busy={!ready || busy}>
            <label>Full name
                <input id="customer-full-name" name="full_name" type="text" autoComplete="name"
                    value={name} onChange={event => { setName(event.target.value); setFieldError(''); }}
                    maxLength={300} required readOnly={!ready} aria-invalid={fieldError ? true : undefined}
                    aria-describedby={fieldError ? 'customer-full-name-error' : undefined} />
            </label>
            {fieldError && <p id="customer-full-name-error" className="form-error" role="alert">{fieldError}</p>}
            {submitError && <p className="form-error" role="alert">{submitError}</p>}
            <button className="button" type="submit" disabled={!ready || busy}>{busy ? 'Saving…' : 'Save and continue'}</button>
        </form>
    </section>;
}
