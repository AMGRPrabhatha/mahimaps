import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppError, configured, user } from '@mahimaps/core/server.ts';
import { customerProfileSetupPath, customerReturnPath, customerSignInPath, hasCustomerFullName } from '@mahimaps/core/customer-onboarding.ts';
import { CustomerNameForm } from '../../../components/customer-name-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Complete your profile', robots: { index: false, follow: false } };

function Unavailable({ next }: { next: string }) {
    return <section className="auth-card" aria-labelledby="customer-setup-heading">
        <h1 id="customer-setup-heading">We couldn’t load your profile</h1>
        <p role="status">Please try again. A journey draft stays in this tab.</p>
        <Link className="button" href={customerProfileSetupPath(next)}>Try again</Link>
    </section>;
}

export default async function CompleteProfile({ searchParams }: Readonly<{
    searchParams: Promise<{ next?: string | string[] }>;
}>) {
    const next = customerReturnPath((await searchParams).next);
    if (!configured()) return <Unavailable next={next} />;

    let session: Awaited<ReturnType<typeof user>>;
    try {
        session = await user();
    } catch (error) {
        if (error instanceof AppError && error.status === 401) redirect(customerSignInPath(next));
        return <Unavailable next={next} />;
    }

    const { data, error } = await session.client.from('profiles').select('full_name').eq('id', session.user.id).maybeSingle();
    if (error || !data) return <Unavailable next={next} />;
    if (hasCustomerFullName(data.full_name)) redirect(next);
    return <CustomerNameForm next={next} />;
}
