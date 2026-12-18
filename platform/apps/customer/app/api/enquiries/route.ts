import { enquirySchema } from '@mahimaps/core/validation.ts';
import { sameOrigin, rateLimit, captcha, privileged, failure } from '@mahimaps/core/server.ts';
export async function POST(request: Request) { try {
    await sameOrigin(request);
    await rateLimit(request, 'enquiry', 5);
    const input = enquirySchema.parse(await request.json());
    await captcha(input.captcha);
    const { data, error } = await privileged().rpc('submit_enquiry', { p: input });
    if (error)
        throw error;
    return Response.json({ reference: data }, { status: 201 });
}
catch (error) {
    return failure(error);
} }
