export const completeProfilePath = '/account/complete-profile';

export function hasCustomerFullName(value: unknown) {
    return typeof value === 'string' && value.trim().length > 0;
}

export function customerReturnPath(value: unknown) {
    const fallback = '/account';
    const origin = 'https://return-origin.invalid';
    const hasControl = (text: string) => Array.from(text).some(c => {
        const point = c.codePointAt(0)!;
        return point < 32 || point === 127;
    });
    if (typeof value !== 'string' || value.length > 2048 || !value.startsWith('/') ||
        value.startsWith('//') || value.includes('\\') || hasControl(value)) return fallback;
    try {
        const url = new URL(value, origin);
        const path = decodeURIComponent(url.pathname);
        if (url.origin !== origin || path.startsWith('//') || path.includes('\\') || hasControl(path))
            return fallback;
        const normalized = new URL(path, origin).pathname.toLowerCase();
        if (/^\/(?:api|auth|login|_next)(?:\/|$)/.test(normalized) ||
            normalized === completeProfilePath || normalized.startsWith(completeProfilePath + '/'))
            return fallback;
        return url.pathname + url.search + url.hash;
    } catch {
        return fallback;
    }
}

export function customerProfileSetupPath(next: unknown) {
    return completeProfilePath + '?' + new URLSearchParams({ next: customerReturnPath(next) }).toString();
}

export function customerSignInPath(next: unknown) {
    return '/login?' + new URLSearchParams({ next: customerReturnPath(next) }).toString();
}
