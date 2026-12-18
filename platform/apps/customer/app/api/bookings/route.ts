import { z } from 'zod';
import { sameOrigin, rpc, failure } from '@mahimaps/core/server.ts';
export async function POST(r: Request) { try {
    await sameOrigin(r);
    const p = z.object({ id: z.uuid(), reason: z.string().trim().min(3).max(2000) }).parse(await r.json());
    await rpc('cancel_booking', { booking: p.id, reason: p.reason, approve: false });
    return Response.json({ ok: true });
}
catch (e) {
    return failure(e);
} }
