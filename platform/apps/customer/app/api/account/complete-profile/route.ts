import { failure, rpc, sameOrigin } from '@mahimaps/core/server.ts';
import { customerProfileCompletionSchema } from '@mahimaps/core/validation.ts';

export async function POST(request: Request) {
    try {
        await sameOrigin(request);
        const input = customerProfileCompletionSchema.parse(await request.json());
        await rpc('complete_customer_profile', { p_full_name: input.full_name });
        return Response.json({ ok: true });
    } catch (error) {
        return failure(error);
    }
}
