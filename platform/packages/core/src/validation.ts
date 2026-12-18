import { z } from 'zod';
export const towns = ['Colombo', 'Bandaranaike Airport', 'Galle', 'Unawatuna', 'Mirissa', 'Matara', 'Udawalawe', 'Ella', 'Kandy', 'Sigiriya', 'Dambulla', 'Yala', 'Nuwara Eliya', 'Negombo', 'Bentota', 'Hikkaduwa', 'Tangalle', 'Arugam Bay'];
const text = (max = 300) => z.string().trim().min(1).max(max);
const count = (max = 60) => z.coerce.number().int().min(0).max(max);
export function colomboDate(now = new Date()) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); }
export const rideSchema = z.object({
    kind: z.enum(['shared', 'private', 'return', 'airport', 'hotel', 'intercity', 'custom']), pickup_town: text(100), pickup_address: text(), destination_town: text(100), dropoff_address: text(),
    travel_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), pickup_time: z.string().regex(/^\d{2}:\d{2}$/), flexible: z.boolean(), earliest_time: z.string().default(''), latest_time: z.string().default(''),
    adults: z.coerce.number().int().min(1).max(60), children: count(), small_luggage: count(), large_luggage: count(), child_seats: count(20), accessibility: z.string().trim().max(1000).default(''), notes: z.string().trim().max(2000).default(''),
    shared_consent: z.boolean(), terms: z.boolean().refine(value => value, { message: 'Please accept the booking and privacy terms.' }), terms_version: z.literal('2026-12-v1')
}).superRefine((p, ctx) => {
    if (p.adults + p.children > 60)
        ctx.addIssue({ code: 'custom', message: 'Maximum 60 passengers per request', path: ['adults'] });
    if (p.kind === 'shared' && !p.shared_consent)
        ctx.addIssue({ code: 'custom', message: 'Consent is required for shared transportation', path: ['shared_consent'] });
    if (p.pickup_town.toLowerCase() === p.destination_town.toLowerCase())
        ctx.addIssue({ code: 'custom', message: 'Choose a different destination', path: ['destination_town'] });
    if (!Number.isFinite(Date.parse(`${p.travel_date}T${p.pickup_time}:00+05:30`)) || new Date(`${p.travel_date}T${p.pickup_time}:00+05:30`) <= new Date())
        ctx.addIssue({ code: 'custom', message: 'Choose a future pickup date and time', path: ['travel_date'] });
    if (p.flexible && (!/^\d{2}:\d{2}$/.test(p.earliest_time) || !/^\d{2}:\d{2}$/.test(p.latest_time) || p.earliest_time > p.pickup_time || p.latest_time < p.pickup_time))
        ctx.addIssue({ code: 'custom', message: 'Time window must contain your preferred pickup time', path: ['earliest_time'] });
});
export type RideInput = z.input<typeof rideSchema>;
export const enquirySchema = z.object({ name: text(150), email: z.email().max(254), phone: z.string().max(25).default(''), subject: text(200), category: z.enum(['general', 'tour', 'destination', 'support']), message: text(4000), website: z.string().max(0).optional(), captcha: z.string().min(1), idempotency_key: z.uuid().optional() });
export const customerFullNameSchema = z.string().trim()
    .min(1, 'Enter your full name.')
    .refine(value => Array.from(value).length <= 150, 'Use 150 characters or fewer.')
    .refine(value => Array.from(value).every(character => {
        const code = character.codePointAt(0)!;
        return code >= 32 && (code < 127 || code > 159) && code !== 0x2028 && code !== 0x2029;
    }), 'Enter your name on one line.');
export const customerProfileCompletionSchema = z.strictObject({ full_name: customerFullNameSchema });
export const profileSchema = z.object({ full_name: text(150), whatsapp: z.union([z.literal(''), z.string().regex(/^\+[1-9]\d{6,14}$/)]), country: z.string().max(100), notification_method: z.enum(['email', 'sms']) });
export const moneySchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const roles = ['owner', 'operations', 'support', 'content', 'finance'] as const;
export type Role = typeof roles[number];
export function approvedInvite(url: string) { try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'chat.whatsapp.com' && !u.port && !u.username && !u.password && !u.search && !u.hash && /^\/[a-zA-Z0-9]+$/.test(u.pathname);
}
catch {
    return false;
} }

export { adminFeedbackPageSize, customerFeedbackSchema, feedbackFilterSchema, feedbackModerationSchema, feedbackPageNumber, feedbackWithdrawalSchema, profileCanLeaveFeedback, publicFeedbackPageSize } from './feedback.ts';
