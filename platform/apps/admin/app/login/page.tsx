import { AuthForm } from '@mahimaps/core/auth-form.tsx';
export default function Login() {
 const required=['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','NEXT_PUBLIC_TURNSTILE_SITE_KEY'];
 const missing=required.filter(key=>!process.env[key]);
 return <main className="login-shell"><div className="login-brand">MahiMaps <span>Operations</span></div>{process.env.NODE_ENV==='development'&&missing.length>0&&<section className="notice" aria-labelledby="admin-local-setup"><h2 id="admin-local-setup">Local admin setup incomplete</h2><p>The login is waiting for these existing service settings in <code>platform/apps/admin/.env.local</code>:</p><ul>{missing.map(key=><li key={key}><code>{key}</code></li>)}</ul><p>Use your existing Supabase project and security-verification configuration, then restart the admin server. Your invited administrator account and authenticator are still required. See <code>ADMIN_SETUP.md</code> for the setup steps.</p><p>No service credentials or authentication rules have been changed.</p></section>}<AuthForm adminMode/></main>;
}
