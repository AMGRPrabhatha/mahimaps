import { customerFeedbackSchema, feedbackWithdrawalSchema } from '@mahimaps/core/feedback.ts';
import { failure, rpc, sameOrigin } from '@mahimaps/core/server.ts';

const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex,nofollow' };

export async function POST(request: Request) {
    try {
        await sameOrigin(request);
        await rpc('submit_customer_feedback', { p: customerFeedbackSchema.parse(await request.json()) });
        return Response.json({ ok: true }, { status: 201, headers });
    } catch (error) { return failure(error); }
}

export async function DELETE(request: Request) {
    try {
        await sameOrigin(request);
        const { revision } = feedbackWithdrawalSchema.parse(await request.json());
        await rpc('withdraw_customer_feedback', { expected_revision: revision });
        return Response.json({ ok: true }, { headers });
    } catch (error) { return failure(error); }
}
