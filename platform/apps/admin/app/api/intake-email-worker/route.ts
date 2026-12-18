import { privileged } from '@mahimaps/core/server.ts';
import { validBearer } from '@mahimaps/core/signatures.ts';
import { dispatchIntakeEmails, intakeWorkerSettings } from '@mahimaps/core/intake-email-worker.ts';

export const runtime = 'nodejs';
export const maxDuration = 25;

export async function POST(request: Request) {
    const headers = { 'Cache-Control': 'no-store' };
    if (process.env.INTAKE_EMAIL_ENABLED !== 'true') return new Response(null, { status: 404, headers });
    const options = intakeWorkerSettings(process.env);
    if (!options) return Response.json({ error: 'Intake email is not configured.' }, { headers, status: 503 });
    if (new URL(request.url).origin !== options.origin || !validBearer(request.headers.get('authorization'), options.secret))
        return new Response(null, { status: 401, headers });
    try {
        const db = privileged();
        return Response.json(await dispatchIntakeEmails((name, args) => db.rpc(name, args), process.env), { headers });
    } catch {
        return Response.json({ error: 'Intake email dispatch is temporarily unavailable.' }, { headers, status: 503 });
    }
}
