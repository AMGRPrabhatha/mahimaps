import { refresh } from '@mahimaps/core/proxy.ts';
import type { NextRequest } from 'next/server';
export async function proxy(request: NextRequest) { return refresh(request, true); }
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|assets/|icon|apple-icon).*)'] };
