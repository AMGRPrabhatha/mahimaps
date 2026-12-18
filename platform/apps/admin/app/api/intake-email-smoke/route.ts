import { privileged } from '@mahimaps/core/server.ts';
import { validBearer } from '@mahimaps/core/signatures.ts';
import { dispatchIntakeEmailSmoke, intakeSmokeWorkerSettings } from '@mahimaps/core/intake-email-worker.ts';

export const runtime = 'nodejs';
export const maxDuration = 25;

export async function POST(request: Request) {
    const headers = { 'Cache-Control': 'no-store' };
    if (process.env.INTAKE_EMAIL_ENABLED !== 'false' || process.env.INTAKE_EMAIL_SMOKE_ENABLED !== 'true')
        return new Response(null, { status: 404, headers });
    const options = intakeSmokeWorkerSettings(process.env);
    const target = new URL(request.url);
    if (!options || target.origin !== options.origin || target.search
        || !validBearer(request.headers.get('authorization'), options.secret))
        return new Response(null, { status: 404, headers });
    try {
        const db = privileged();
        return Response.json(await dispatchIntakeEmailSmoke((name, args) => db.rpc(name, args), process.env), { headers });
    } catch {
        return Response.json({ error: 'Intake email smoke dispatch is temporarily unavailable.' }, { headers, status: 503 });
    }
}
