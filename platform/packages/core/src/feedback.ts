import { z } from 'zod';

export const guestFeedbackName = 'MahiMaps traveller';
export const feedbackStatuses = ['pending', 'approved', 'rejected', 'unpublished', 'withdrawn'] as const;
export const feedbackStatusSchema = z.enum(feedbackStatuses);
export type FeedbackStatus = z.infer<typeof feedbackStatusSchema>;
export const feedbackDecisions = ['approve', 'reject', 'unpublish'] as const;
export const feedbackDecisionSchema = z.enum(feedbackDecisions);
export const feedbackFilterSchema = z.enum(['all', ...feedbackStatuses]);
export const publicFeedbackPageSize = 6;
export const adminFeedbackPageSize = 20;

const publicName = /^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u;
const contactDetails = /[@<>]|[a-z][a-z0-9+.-]*:\/\/|www\.|[a-z0-9][a-z0-9.-]*\.(?:com|net|org|lk|io|co|me|app|info)(?:[^a-z]|$)|\p{Nd}(?:[\s()+.-]*\p{Nd}){6,}/iu;

export const customerFeedbackSchema = z.strictObject({
    public_name: z.string().trim().max(40, 'Use a name of 40 characters or less.')
        .refine(value => !value || (value.length >= 2 && publicName.test(value) && !contactDetails.test(value)),
            'Use a first name or nickname without digits or contact details, or leave it blank.')
        .default('').transform(value => value || guestFeedbackName),
    comment: z.string().trim().min(20, 'Write at least 20 characters.').max(700, 'Keep your feedback to 700 characters or less.')
        .refine(value => !contactDetails.test(value), 'Please leave out contact details, web links and markup.'),
    rating: z.number().int().min(1, 'Choose a rating from 1 to 5.').max(5, 'Choose a rating from 1 to 5.'),
    consent: z.literal(true, { error: 'Confirm that your chosen name, rating and feedback can be shared publicly after review.' }),
});

export const feedbackWithdrawalSchema = z.strictObject({ revision: z.number().int().min(1).max(2147483647) });
export const feedbackModerationSchema = feedbackWithdrawalSchema.extend({ decision: feedbackDecisionSchema });
export const publicFeedbackRowSchema = z.object({
    id: z.uuid(),
    public_name: z.string().min(1).max(40),
    comment: z.string().min(1).max(700),
    rating: z.number().int().min(1).max(5),
});
export const customerFeedbackRecordSchema = publicFeedbackRowSchema.omit({ id: true }).extend({
    status: feedbackStatusSchema,
    revision: feedbackWithdrawalSchema.shape.revision,
    submitted_at: z.string(),
    updated_at: z.string(),
    published_at: z.string().nullable(),
});
export const customerFeedbackSnapshotSchema = z.object({
    ready: z.boolean(),
    deletion_pending: z.boolean(),
    feedback: customerFeedbackRecordSchema.nullable(),
});
export const publicFeedbackPageSchema = z.object({
    rows: z.array(publicFeedbackRowSchema).max(publicFeedbackPageSize),
    count: z.number().int().nonnegative(),
});
export type CustomerFeedbackSnapshot = z.infer<typeof customerFeedbackSnapshotSchema>;
export type PublishedFeedbackPage = z.infer<typeof publicFeedbackPageSchema>;

export function feedbackPageNumber(value: unknown) {
    const page = typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value)) ? Number(value) : 1;
    return Number.isSafeInteger(page) ? Math.min(10000, Math.max(1, page)) : 1;
}

export function profileCanLeaveFeedback(profile: {
    full_name?: string | null; email?: string | null; phone?: string | null; deletion_requested_at?: string | null;
}) {
    return Boolean(profile.full_name?.trim() && (profile.email?.trim() || profile.phone?.trim()) && !profile.deletion_requested_at);
}
