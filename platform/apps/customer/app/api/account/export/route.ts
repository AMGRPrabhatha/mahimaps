import { user, failure } from '@mahimaps/core/server.ts';
import { customerFeedbackSnapshotSchema } from '@mahimaps/core/feedback.ts';

export async function GET() {
    try {
        const { client, user: customer } = await user();
        const [profile, requests, quotations, bookings, history, feedback] = await Promise.all([
            client.from('profiles').select('full_name,email,phone,whatsapp,country,notification_method,created_at,deletion_requested_at,data_access_requested_at').eq('id', customer.id).single(),
            client.from('ride_requests').select('*').eq('customer_id', customer.id),
            client.from('quotations').select('reference,version,price_minor,currency,pickup_at,valid_until,snapshot,status,created_at').eq('customer_id', customer.id),
            client.rpc('customer_bookings'),
            client.rpc('customer_history', { request_uuid: null }),
            client.rpc('customer_feedback_snapshot'),
        ]);
        for (const result of [profile, requests, quotations, bookings, history]) if (result.error) throw result.error;
        // Preserve the existing export during a staged rollout in which the new RPC isn’t present yet.
        if (feedback.error && !['PGRST202', '42883'].includes(feedback.error.code)) throw feedback.error;
        const personalFeedback = feedback.error ? null : customerFeedbackSnapshotSchema.parse(feedback.data).feedback;
        return Response.json({
            exported_at: new Date().toISOString(), profile: profile.data, requests: requests.data,
            quotations: quotations.data, bookings: bookings.data, history: history.data, feedback: personalFeedback,
        }, { headers: { 'Content-Disposition': 'attachment; filename="mahimaps-account-data.json"', 'Cache-Control': 'private,no-store', 'X-Robots-Tag': 'noindex,nofollow' } });
    } catch (error) { return failure(error); }
}
