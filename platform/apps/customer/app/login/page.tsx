import { AuthForm } from '@mahimaps/core/auth-form.tsx';
export const metadata = { title: 'Sign in', robots: { index: false, follow: false } };
export default function Login() {
    // Keep phone sign-in available for a later, deliberate re-enable.
    return <AuthForm showCustomerPhoneOtp={process.env.MAHIMAPS_CUSTOMER_PHONE_OTP_ENABLED === 'true'} />;
}
