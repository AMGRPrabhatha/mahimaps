'use client';
import { createBrowserClient } from '@supabase/ssr';
let client: ReturnType<typeof createBrowserClient> | undefined;
export function browserDB() { if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    throw new Error('Account services are awaiting configuration. Please contact MahiMaps.'); return client ??= createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{cookieOptions:{secure:location.protocol==='https:',sameSite:'lax',path:'/'}}); }
