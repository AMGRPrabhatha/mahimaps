'use client';
import {sendAuthentication,verifyAuthentication,authenticationMessage} from './auth-flow';
import { useEffect, useState } from 'react';
import Script from 'next/script';
import { browserDB } from './browser';
import { safeReturn } from './domain';
import { customerProfileSetupPath, customerReturnPath } from './customer-onboarding';
declare global {
    interface Window {
        turnstile?: {
            render: (el: HTMLElement, options: Record<string, unknown>) => string;
            reset: (id?: string) => void;
        };
    }
}
export function Captcha({ onToken }: {
    onToken: (value: string) => void;
}) { const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY; return key ? <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => { const el = document.getElementById('security-check'); if (el && !el.childNodes.length)
    window.turnstile?.render(el, { sitekey: key, callback: onToken, 'expired-callback': () => onToken('') }); }}/><div id="security-check"/></> : <p className="notice">Security verification is awaiting configuration.</p>; }
export function AuthForm({ adminMode = false, showCustomerPhoneOtp = false }: {
    adminMode?: boolean;
    showCustomerPhoneOtp?: boolean;
}) {
    const phoneAvailable = !adminMode && showCustomerPhoneOtp;
    const [selectedMethod, setMethod] = useState<'email' | 'phone'>('email');
    const method = phoneAvailable ? selectedMethod : 'email';
    const [contact, setContact] = useState(''), [prefix, setPrefix] = useState('+44'), [code, setCode] = useState(''), [sent, setSent] = useState(false), [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [cooldown, setCooldown] = useState(0), [token, setToken] = useState('');
    useEffect(() => { if (cooldown <= 0)
        return; const t = setTimeout(() => setCooldown(cooldown - 1), 1000); return () => clearTimeout(t); }, [cooldown]);
    async function send(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setMessage('');
        try {
            const db = browserDB();
            const requestedPath = new URLSearchParams(location.search).get('next');
            const next = adminMode ? safeReturn(requestedPath, '/') : customerReturnPath(requestedPath);
            await sendAuthentication(db.auth,{method,contact,prefix,captcha:token,origin:location.origin,next,admin:adminMode});
            setSent(true);
            setCooldown(60);
            setMessage(method === 'email' ? 'Check your email for a secure sign-in link. If your email includes a code, you can enter it below.' : 'Enter the SMS code sent to your international number.');
            window.turnstile?.reset();
            setToken('');
        }
        catch (e) {
            setMessage(authenticationMessage(e));
        }
        finally {
            window.turnstile?.reset();setToken('');setBusy(false);
        }
    }
    async function verify(e: React.FormEvent) { e.preventDefault(); setBusy(true); try {
        const db = browserDB();
        await verifyAuthentication(db.auth,{method,contact,prefix,code});
        const requestedPath = new URLSearchParams(location.search).get('next');
        location.assign(adminMode ? safeReturn(requestedPath, '/') : customerProfileSetupPath(requestedPath));
    }
    catch (e) {
        setMessage(authenticationMessage(e,true));
    }
    finally {
        setBusy(false);
    } }
    return <div className="auth-card"><p className="eyebrow">{adminMode ? 'INVITATION ONLY' : 'YOUR NEXT JOURNEY STARTS HERE'}</p><h1>{adminMode ? 'Team sign in' : 'Welcome to MahiMaps'}</h1><p>{adminMode ? 'Sign in with your invited email, then verify your authenticator.' : 'Sign in or create your customer account. No password to remember.'}</p>{phoneAvailable && <div className="tabs"><button onClick={() => { setMethod('email'); setSent(false); setContact(''); }} aria-pressed={method === 'email'}>Email</button><button onClick={() => { setMethod('phone'); setSent(false); setContact(''); }} aria-pressed={method === 'phone'}>Phone OTP</button></div>}
 <form onSubmit={send}><label>{method === 'email' ? 'Email address' : 'International mobile number'}{method === 'phone' && <select aria-label="Country calling code" value={prefix} onChange={e => setPrefix(e.target.value)}>{[['+44', 'UK +44'], ['+94', 'Sri Lanka +94'], ['+1', 'US / Canada +1'], ['+61', 'Australia +61'], ['+49', 'Germany +49'], ['+33', 'France +33'], ['+91', 'India +91'], ['+31', 'Netherlands +31'], ['+39', 'Italy +39'], ['+34', 'Spain +34'], ['+65', 'Singapore +65'], ['+81', 'Japan +81']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}<input required type={method === 'email' ? 'email' : 'tel'} autoComplete={method === 'email' ? 'email' : 'tel'} value={contact} onChange={e => setContact(e.target.value)} placeholder={method === 'email' ? 'you@example.com' : 'Or enter any full +country number'}/></label><Captcha onToken={setToken}/><button className="button" disabled={busy || cooldown > 0 || !token}>{cooldown ? `Resend in ${cooldown}s` : sent ? 'Resend sign-in code' : 'Continue securely'}</button></form>
 {sent && <form onSubmit={verify}><label>Verification code<input value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" minLength={6} maxLength={10} required/></label><button className="button secondary" disabled={busy}>Verify code</button></form>}<p role="status">{message}</p><small>By continuing, you agree to our <a href="/terms-and-conditions">terms</a> and <a href="/privacy-policy">privacy policy</a>.{(adminMode || phoneAvailable) && ' Email is an alternative when roaming SMS is unavailable.'}</small></div>;
}
export function MFA() {
    const [qr, setQr] = useState(''), [factor, setFactor] = useState(''), [code, setCode] = useState(''), [message, setMessage] = useState('');
    async function prepare() { try {
        const db = browserDB();
        const { data, error } = await db.auth.mfa.listFactors();
        if (error)
            throw error;
        const verified = data.totp.find((f: {
            status: string;
            id: string;
        }) => f.status === 'verified');
        if (verified) {
            setFactor(verified.id);
            return;
        }
        for (const pending of data.totp.filter((f: {
            status: string;
            id: string;
        }) => f.status === 'unverified'))
            await db.auth.mfa.unenroll({ factorId: pending.id });
        const result = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'MahiMaps administration' });
        if (result.error)
            throw result.error;
        setFactor(result.data.id);
        setQr(result.data.totp.qr_code);
    }
    catch (e) {
        setMessage(e instanceof Error ? e.message : 'MFA unavailable');
    } }
    async function verify(e: React.FormEvent) { e.preventDefault(); try {
        const { error } = await browserDB().auth.mfa.challengeAndVerify({ factorId: factor, code });
        if (error)
            throw error;
        location.assign('/');
    }
    catch (e) {
        setMessage(e instanceof Error ? e.message : 'Verification failed');
    } }
    return <div className="auth-card"><h1>Verify your authenticator</h1><p>Administrator access requires a time-based code from your authenticator app.</p>{!factor ? <button className="button" onClick={prepare}>Set up or verify MFA</button> : <><p>Scan this QR code in your authenticator if setting up for the first time.</p>{qr && <img src={qr} width="220" height="220" alt="Authenticator enrollment QR code"/>}<form onSubmit={verify}><label>Six-digit code<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required value={code} onChange={e => setCode(e.target.value)}/></label><button className="button">Verify and continue</button></form></>}<p role="status">{message}</p></div>;
}
export function SignOut() { return <button className="text-button" onClick={async () => { await browserDB().auth.signOut(); sessionStorage.removeItem('mahimaps:request');sessionStorage.removeItem('mahimaps:analytics-events');sessionStorage.removeItem('mahimaps:confirmation-analytics'); location.assign('/login'); }}>Sign out</button>; }
