import {sectionSchema,contentMetadataSchema,homepageSectionsSchema,assertMediaUrl} from '@mahimaps/core/cms.ts';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { admin, sameOrigin, rpc, failure, privileged, AppError } from '@mahimaps/core/server.ts';
import { modules } from '@mahimaps/core/modules.ts';
import { approvedInvite, roles } from '@mahimaps/core/validation.ts';
const payload = z.object({ action: z.string(), module: z.string().optional(), id: z.uuid().nullable().optional(), data: z.record(z.string(), z.unknown()).default({}), idempotency_key: z.uuid().optional() });
export async function POST(request: Request) {
    try {
        await sameOrigin(request);
        const p = payload.parse(await request.json());
        const session = await admin(p.action === 'moderate_feedback' ? ['owner', 'content'] : undefined);
        let result: unknown;
        const data = p.data;
        if (p.action === 'moderate_feedback') {
            const input = z.strictObject({ decision: z.enum(['approve', 'reject', 'unpublish']), revision: z.number().int().nonnegative() }).parse(data);
            result = await rpc('moderate_customer_feedback', { feedback_uuid: z.uuid().parse(p.id), expected_revision: input.revision, decision: input.decision });
        }
        else if (p.action === 'save') {
            const mod = p.module ? modules[p.module] : null;
            if (!mod?.table || !mod.fields || !mod.roles.includes(session.role))
                throw new AppError('Permission denied', 403);
            const allowed = [...mod.fields.map(f => f.name),...(mod.kind?['social_image_picker']:[])];
            if (Object.keys(data).some(k => !allowed.includes(k)))
                throw new AppError('Unsupported field');
            for (const field of mod.fields) {
                const value = data[field.name];
                if (field.required && (value === undefined || value === null || value === ''))
                    throw new AppError(`${field.label} is required`);
                if (value !== undefined && field.type === 'number' && (!Number.isSafeInteger(value) || Number(value) < 0))
                    throw new AppError(`Invalid ${field.label}`);
                if (typeof value === 'string' && value.length > 15000)
                    throw new AppError('Field too long');
            }
            if (mod.kind) {
                const title = typeof data.seo_title === 'string' ? data.seo_title : '', description = typeof data.seo_description === 'string' ? data.seo_description : '';
                delete data.seo_title;
                delete data.seo_description;
                data.kind = mod.kind;
                let prior: Record<string, unknown> = {};
                if (p.id) {
                    const { data: existing } = await session.client.from('content_entries').select('metadata').eq('id', p.id).single();
                    prior = existing?.metadata || {};
                }
                const details=contentMetadataSchema.parse(data.details||{});delete data.details;const sharing=String(data.social_image_picker||'');delete data.social_image_picker;data.metadata=contentMetadataSchema.parse({...prior,...details,title,description,og_image:sharing||details.og_image});assertMediaUrl(data.image_url);assertMediaUrl((data.metadata as Record<string,unknown>).og_image);
                if (!Array.isArray(data.body))
                    data.body = [];
                data.body=z.array(sectionSchema).max(40).parse(data.body);for(const section of data.body as {image_url?:string}[])assertMediaUrl(section.image_url);for(const image of (data.metadata as {gallery?:string[]}).gallery||[])assertMediaUrl(image);
            }
            if (mod.action) {
                if (data.valid_until)
                    data.valid_until = new Date(String(data.valid_until) + '+05:30').toISOString();
                const action=mod.action==='send_quotation'&&data.save_as_draft?'save_quotation_draft':mod.action;delete data.save_as_draft;result = await rpc(action, mod.action === 'send_quotation' ? { p: data } : { p: data, idem: z.uuid().parse(p.idempotency_key) });
            }
            else {
                if (['gallery', 'contact-enquiries'].includes(p.module!) && !p.id)
                    throw new AppError('Choose a record to edit');
                result=mod.kind?await rpc('save_content_entry',{p:data,record_uuid:p.id??null}):await rpc('manage_record',{entity:mod.table,p:data,record_uuid:p.id??null});
            }
        }
        else if (p.action === 'save_trip') {
            await admin(['owner', 'operations']);
            const values = z.object({ kind: z.enum(['shared', 'private']), driver_id: z.uuid().or(z.literal('')), vehicle_id: z.uuid().or(z.literal('')), departure_at: z.iso.datetime({ offset: true }), arrival_at: z.iso.datetime({ offset: true }), internal_notes: z.string().max(2000).optional() }).parse(data.trip);
            const ids = z.array(z.uuid()).min(1).max(60).parse(data.request_ids);
            const stops = z.array(z.object({ request_id: z.uuid(), position: z.number().int().min(0), kind: z.enum(['pickup', 'dropoff']), arrival_at: z.iso.datetime({ offset: true }) })).max(120).parse(data.stops);
            result = await rpc('save_trip', { p: values, request_ids: ids, stops, trip_uuid: p.id ?? null });
        }
        else if (p.action === 'confirm_trip') {
            await admin(['owner', 'operations']);
            result = await rpc('confirm_trip', { trip: z.uuid().parse(p.id) });
        }
        else if(p.action==='reopen_trip'){await admin(['owner','operations']);result=await rpc('reopen_trip_for_revision',{trip:z.uuid().parse(p.id),reason:z.string().min(3).max(2000).parse(data.reason)});}
        else if(p.action==='cancel_trip'){await admin(['owner','operations']);result=await rpc('cancel_trip',{trip:z.uuid().parse(p.id),reason:z.string().min(3).max(2000).parse(data.reason)});}
    else if (p.action === 'progress_trip') {
            await admin(['owner', 'operations']);
            result = await rpc('progress_trip', { trip: z.uuid().parse(p.id), next_status: z.enum(['in_progress', 'completed']).parse(data.status) });
        }
        else if(p.action==='publish_quote'){await admin(['owner','operations']);result=await rpc('publish_quotation',{quotation:z.uuid().parse(p.id)});}
        else if(p.action==='retry_notification'){await admin(['owner']);result=await rpc('retry_notification',{job:z.uuid().parse(p.id)});}
        else if (p.action === 'request_status') {
            await admin(['owner', 'operations', 'support']);
            result = await rpc('set_request_status', { request: z.uuid().parse(p.id), next_status: z.string().parse(data.status), reason: z.string().min(1).max(2000).parse(data.reason) });
        }
        else if (p.action === 'note') {
            result = await rpc('manage_record', { entity: 'internal_notes', p: { request_id: z.uuid().parse(p.id), note: z.string().min(1).max(2000).parse(data.note) }, record_uuid: null });
        }
        else if (p.action === 'cancel_booking') {
            result = await rpc('cancel_booking', { booking: z.uuid().parse(p.id), reason: z.string().min(3).max(2000).parse(data.reason), approve: true });
        }
        else if(p.action==='archive_media'){await admin(['owner','content']);result=await rpc('archive_media',{asset:z.uuid().parse(p.id)});}
    else if(p.action==='replace_media'){await admin(['owner','content']);result=await rpc('replace_media',{old_asset:z.uuid().parse(p.id),new_asset:z.uuid().parse(data.replacement)});}
    else if (p.action === 'redirect') {
            await admin(['owner', 'content']);
            result = await rpc('save_redirect', { old_path: z.string().max(500).parse(data.source), new_path: z.string().max(500).parse(data.destination) });
        }
        else if (p.action === 'document') {
            await admin(['owner', 'operations']);
            const vehicle = z.boolean().parse(data.vehicle);
            result = await rpc('manage_record', { entity: vehicle ? 'vehicle_documents' : 'driver_documents', p: { [vehicle ? 'vehicle_id' : 'driver_id']: z.uuid().parse(p.id), path: z.string().min(1).max(500).parse(data.path), document_type: z.string().min(1).max(100).parse(data.document_type), expires_on: data.expires_on || null }, record_uuid: null });
        }
        else if (p.action === 'withdraw_quote' || p.action === 'revise_quote') {
            await admin(['owner', 'operations']);
            result = await rpc(p.action === 'withdraw_quote' ? 'withdraw_quotation' : 'revise_accepted_quotation', { quotation: z.uuid().parse(p.id), reason: z.string().min(3).max(2000).parse(data.reason) });
        }
        else if (p.action === 'progress_booking') {
            await admin(['owner', 'operations']);
            result = await rpc('progress_booking', { booking: z.uuid().parse(p.id), next_status: z.enum(['picked_up', 'dropped_off']).parse(data.status) });
        }
        else if (p.action === 'setting') {
            await admin(['owner', 'content']);
            const key = z.string().parse(data.key);const value=key==='homepage_sections'?{sections:homepageSectionsSchema.parse(data.sections)}:z.record(z.string(),z.unknown()).parse(data.value);if(key==='homepage'&&(!value.title||!value.description||!value.image))throw new AppError('Hero title, description and image are required');if(key==='contact'){z.email().parse(value.email);z.string().min(1).parse(value.phone)}if(key==='social'){for(const v of Object.values(value))if(v&&!/^https:\/\//.test(String(v)))throw new AppError('Social links must use HTTPS');}
            if(key==='homepage'){assertMediaUrl(value.image);assertMediaUrl(value.intro_image)}if(key==='seo')assertMediaUrl(value.og_image);
            if (key === 'driver_community' && value.enabled && !approvedInvite(String(value.url)))
                throw new AppError('Use an approved HTTPS WhatsApp community invite');
            result = await rpc('save_setting', { setting_key: key, setting_value: value, is_public: true });
        }
        else if (p.action === 'finances') {
            await admin(['owner', 'finance']);
            result = await rpc('save_finances', { trip: z.uuid().parse(p.id), p: z.object({ currency: z.string().regex(/^[A-Z]{3}$/), driver_cost_minor: z.number().int().nonnegative(), other_cost_minor: z.number().int().nonnegative(), commission_method: z.enum(['manual', 'fixed', 'percentage']), commission_value: z.number().nonnegative() }).parse(data) });
        }
        else if (p.action === 'invite_admin') {
            await admin(['owner']);
            const email = z.email().parse(data.email), role = z.enum(roles).parse(data.role);
            const { data: invite, error } = await privileged().auth.admin.inviteUserByEmail(email, { redirectTo: (process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3001') + '/auth/callback' });
            if (error || !invite.user)
                throw new AppError('Invitation could not be created. Check existing accounts and provider configuration.');
            result = await rpc('set_admin_role', { target: invite.user.id, new_role: role, enabled: true });
        }
        else if (p.action === 'admin_role') {
            await admin(['owner']);
            result = await rpc('set_admin_role', { target: z.uuid().parse(p.id), new_role: z.enum(roles).parse(data.role), enabled: z.boolean().parse(data.active) });
        }
        else
            throw new AppError('Unsupported operation');
        revalidatePath('/','layout');
        if(process.env.REVALIDATION_SECRET&&process.env.NEXT_PUBLIC_SITE_URL&&(['save','setting','replace_media','archive_media'].includes(p.action))){try{const refresh=await fetch(new URL('/api/revalidate',process.env.NEXT_PUBLIC_SITE_URL),{method:'POST',headers:{Authorization:'Bearer '+process.env.REVALIDATION_SECRET},signal:AbortSignal.timeout(4000)});if(!refresh.ok)console.error('Public cache invalidation needs attention')}catch{console.error('Public cache invalidation unavailable; uncached SSR still reads current content')}}
        return Response.json({ ok: true, result });
    }
    catch (error) {
        return failure(error);
    }
}
