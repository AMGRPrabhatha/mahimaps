import { z } from 'zod';
import { rideSchema } from '@mahimaps/core/validation.ts';
import { sameOrigin, rpc, failure } from '@mahimaps/core/server.ts';
export async function POST(request: Request) { try {
    await sameOrigin(request);
    const input = await request.json();
    const p = rideSchema.parse(input);
    const id = z.uuid().parse(input.idempotency_key);
    const result = await rpc('create_ride_request', { p, idem: id });
    return Response.json({ request: result }, { status: 201 });
}
catch (error) {
    return failure(error);
} }
