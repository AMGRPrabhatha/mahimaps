import { db } from '@mahimaps/core/server.ts';
import { customerProfileSetupPath, customerReturnPath } from '@mahimaps/core/customer-onboarding.ts';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
    const url = new URL(request.url);
    const hash = url.searchParams.get('token_hash');
    const type = url.searchParams.get('type');
    if (hash && (type === 'email' || type === 'invite' || type === 'email_change')) {
        const { error } = await (await db()).auth.verifyOtp({ token_hash: hash, type });
        if (!error) {
            const next = url.searchParams.get('next');
            const destination = type === 'email_change' ? customerReturnPath(next) : customerProfileSetupPath(next);
            return NextResponse.redirect(new URL(destination, url.origin));
        }
    }
    return NextResponse.redirect(new URL('/login?error=authentication', url.origin));
}
