import { z } from 'zod';
import { sameOrigin, rpc, failure } from '@mahimaps/core/server.ts';
export async function POST(r: Request) { try {
    await sameOrigin(r);
    const p = z.object({ id: z.uuid(), accept: z.boolean() }).parse(await r.json());
    const id = await rpc('respond_quotation', { quotation: p.id, accept: p.accept });
    return Response.json({ booking_id: id });
}
catch (e) {
    return failure(e);
} }
