import { profileSchema } from '@mahimaps/core/validation.ts';
import { sameOrigin, rpc, failure } from '@mahimaps/core/server.ts';
export async function PATCH(r: Request) { try {
    await sameOrigin(r);
    await rpc('update_profile', { p: profileSchema.parse(await r.json()) });
    return Response.json({ ok: true });
}
catch (e) {
    return failure(e);
} }
export async function DELETE(r: Request) { try {
    await sameOrigin(r);
    await rpc('request_account_deletion', {});
    return Response.json({ ok: true });
}
catch (e) {
    return failure(e);
} }
