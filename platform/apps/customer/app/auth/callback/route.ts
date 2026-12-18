import { db } from '@mahimaps/core/server.ts';
import { customerProfileSetupPath } from '@mahimaps/core/customer-onboarding.ts';
import { NextResponse } from 'next/server';
export async function GET(request: Request) { const url = new URL(request.url); const code = url.searchParams.get('code'); if (code) {
    const { error } = await (await db()).auth.exchangeCodeForSession(code);
    if (!error)
        return NextResponse.redirect(new URL(customerProfileSetupPath(url.searchParams.get('next')), url.origin));
} return NextResponse.redirect(new URL('/login?error=authentication', url.origin)); }
