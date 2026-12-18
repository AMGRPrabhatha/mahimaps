const templates = ['intake_operations_email', 'intake_traveller_email'] as const;
export type IntakeTemplate = typeof templates[number];
export type IntakeEmailPayload = { kind?: string; reference?: string; record_id?: string; smoke_test?: boolean; details?: Record<string, unknown> };

export function isIntakeEmailTemplate(template: string): template is IntakeTemplate {
    return (templates as readonly string[]).includes(template);
}

export function httpsOrigin(value: string | undefined) {
    if (!value) return null;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password && !url.port
            && url.pathname === '/' && !url.search && !url.hash ? url.origin : null;
    } catch { return null; }
}

export function singleMailbox(value: string | undefined) {
    return !!value && value.length <= 254 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value)
        && Array.from(value).every(c => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127);
}

export function configuredIntakeEmail(env: NodeJS.ProcessEnv) {
    const from = env.EMAIL_FROM;
    const display = from?.match(/^[^<>\r\n,;]+<([^<>]+)>$/);
    return !!env.RESEND_API_KEY && !!from && from.length <= 325
        && singleMailbox(display ? display[1] : from)
        && singleMailbox(env.OPERATIONS_EMAIL) && singleMailbox(env.EMAIL_REPLY_TO)
        && !!httpsOrigin(env.NEXT_PUBLIC_ADMIN_URL);
}

// The operator pins one reference and two literal addresses. No request body can set them.
export function configuredIntakeSmokeMail(env: NodeJS.ProcessEnv) {
    const reference = env.INTAKE_EMAIL_SMOKE_REFERENCE;
    const traveller = env.INTAKE_EMAIL_SMOKE_TRAVELLER_EMAIL;
    const operations = env.INTAKE_EMAIL_SMOKE_OPERATIONS_EMAIL;
    if (env.INTAKE_EMAIL_ENABLED !== 'false' || env.INTAKE_EMAIL_SMOKE_ENABLED !== 'true'
        || !reference || !/^ENQ-[A-F0-9]{12}$/.test(reference)
        || !traveller || !singleMailbox(traveller)
        || !operations || operations !== env.OPERATIONS_EMAIL || operations !== env.EMAIL_REPLY_TO
        || operations.toLowerCase() === traveller.toLowerCase()
        || !configuredIntakeEmail(env)) return null;
    return { reference, traveller, operations };
}

export function intakeSmokeMessage(
    job: { template: string; recipient: string; channel: string; payload: IntakeEmailPayload },
    scope: NonNullable<ReturnType<typeof configuredIntakeSmokeMail>>,
) {
    if (job.channel !== 'email' || job.payload?.smoke_test !== true || job.payload.kind !== 'contact'
        || job.payload.reference !== scope.reference) return null;
    if (job.template === 'intake_operations_email' && job.recipient === '@operations') return {
        to: scope.operations,
        subject: '[TEST] New MahiMaps contact enquiry',
        text: 'This is a delivery test. A sample contact enquiry was received. No action is needed.',
    };
    if (job.template === 'intake_traveller_email' && job.recipient === scope.traveller) return {
        to: scope.traveller,
        subject: '[TEST] MahiMaps enquiry received',
        text: 'Thank you. We received your test enquiry. This is a delivery test only.',
    };
    return null;
}

const kinds = {
    shared_taxi: 'Shared Taxi request',
    private_transfer: 'Private Transfer request',
    contact: 'Contact enquiry',
} as const;
const travellerFields = [['name', 'Name'], ['email', 'Email'], ['phone', 'Phone']] as const;
const rideFields = [
    ['journey_kind', 'Journey type'], ['pickup_town', 'Pickup town'], ['pickup_address', 'Pickup address'],
    ['destination_town', 'Destination town'], ['dropoff_address', 'Drop-off address'], ['travel_date', 'Travel date'],
    ['pickup_time', 'Preferred pickup time (Sri Lanka)'], ['flexible', 'Flexible pickup'],
    ['earliest_time', 'Earliest pickup (Sri Lanka)'], ['latest_time', 'Latest pickup (Sri Lanka)'],
    ['adults', 'Adults'], ['children', 'Children'], ['small_luggage', 'Small luggage'], ['large_luggage', 'Large luggage'],
    ['child_seats', 'Child seats'], ['accessibility', 'Accessibility needs'], ['notes', 'Customer notes'],
    ['shared_consent', 'Shared travel consent'],
] as const;
const enquiryFields = [['category', 'Category'], ['subject', 'Subject'], ['message', 'Customer message']] as const;

function detailText(value: unknown) {
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (typeof value === 'number') return String(value);
    if (typeof value !== 'string') return '';
    return Array.from(value.slice(0, 4_000), c => c === '\n' || c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127 ? c : ' ')
        .join('').trim().replaceAll('\n', '\n  ');
}

export function renderIntakeEmail(template: IntakeTemplate, payload: IntakeEmailPayload, env: NodeJS.ProcessEnv) {
    if (!payload || typeof payload !== 'object') return null;
    const kind = payload.kind as keyof typeof kinds;
    if (!kind || !Object.hasOwn(kinds, kind)) return null;
    const reference = payload.reference;
    if (!reference || !/^(REQ|ENQ)-[A-F0-9]{12}$/.test(reference)
        || (kind === 'contact') !== reference.startsWith('ENQ-')) return null;
    const label = kinds[kind];
    if (template === 'intake_traveller_email') {
        const next = kind === 'contact'
            ? 'Our team will review your message and get back to you.'
            : 'Our team will review your request and follow up with a personal quotation. This is not a booking confirmation.';
        return {
            subject: 'MahiMaps: we received your ' + label + ' (' + reference + ')',
            text: 'Thank you. We received your ' + label + '.\n\nReference: ' + reference + '\n\n' + next + '\n\nMahiMaps',
        };
    }
    const origin = httpsOrigin(env.NEXT_PUBLIC_ADMIN_URL), record = payload.record_id, details = payload.details;
    if (!origin || !record || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(record) || !details)
        return null;
    const href = new URL(kind === 'contact' ? '/contact-enquiries' : '/ride-requests', origin);
    href.searchParams.set('record', record);
    const lines = [...travellerFields, ...(kind === 'contact' ? enquiryFields : rideFields)]
        .flatMap(([key, label]) => { const value = detailText(details[key]); return value ? [label + ': ' + value] : []; });
    return {
        subject: 'New MahiMaps ' + label + ' (' + reference + ')',
        text: ['A new ' + label + ' was saved in MahiMaps Admin.', 'Reference: ' + reference,
            '', ...lines, '', 'Review in Admin: ' + href.href].join('\n'),
    };
}
