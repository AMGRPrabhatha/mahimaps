import { MFA } from '@mahimaps/core/auth-form.tsx';
import { configured, user } from '@mahimaps/core/server.ts';
import { redirect } from 'next/navigation';
export default async function MFAPage() { if (!configured())
    redirect('/login'); const session = await user().catch(() => null); if (!session)
    redirect('/login'); const { data } = await session.client.from('admin_profiles').select('active').eq('id', session.user.id).single(); if (!data?.active)
    return <main className="auth-card"><h1>Invitation required</h1><p>This account is not an active MahiMaps administrator.</p></main>; return <MFA />; }
