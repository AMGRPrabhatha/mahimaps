import {z} from 'zod';
import {slugPath} from '@mahimaps/core/cms.ts';
import {modules,type Module} from '@mahimaps/core/modules.ts';
export const categories=[
 {key:'dashboard',label:'Dashboard',href:'/',items:['dashboard']},
 {key:'bookings',label:'Bookings',href:'/ride-requests',items:['ride-requests','quotations','bookings','private-trips']},
 {key:'shared',label:'Shared Trips',href:'/shared-trips',items:['shared-trips']},
 {key:'fleet',label:'Drivers & Vehicles',href:'/drivers',items:['drivers','vehicles']},
 {key:'customers',label:'Customers',href:'/customers',items:['customers','contact-enquiries']},
 {key:'content',label:'Website Content',href:'/website-content',items:['website-content','hero-content','website-pages','tour-packages','destinations','services','gallery','media-library','blog','testimonials','customer-feedback','faqs','seo-management']},
 {key:'finance',label:'Finance',href:'/finance',items:['finance','payments','driver-payouts','financial-reports']},
 {key:'settings',label:'Settings',href:'/settings',items:['settings','website-settings','integration-settings','security-settings','admin-users','audit-logs','delivery-logs','notifications']}
];
const virtual:Record<string,Module>={
 'website-content':{label:'Website Content',roles:['owner','content']},
 'customer-feedback':{label:'Customer Feedback',roles:['owner','content']},
 'hero-content':{label:'Hero Content',table:'site_settings',roles:['owner','content']},
 finance:{label:'Finance',roles:['owner','finance']},
 settings:{label:'Settings',roles:['owner','operations','support','finance','content']},
 'integration-settings':{label:'Integration Settings',roles:['owner']},
 'security-settings':{label:'Security Settings',roles:['owner','operations','support','finance','content']}
};
export const adminModules={...modules,...virtual};
export function categoryFor(key:string){return categories.find(c=>c.items.includes(key))||categories[0]}
export const descriptions:Record<string,string>={
 'website-pages':'Manage page copy and publish status','hero-content':'Homepage hero images and sections','gallery':'Curate photographs and publish images','media-library':'Reuse existing uploaded assets','tour-packages':'Itineraries, inclusions and pricing','destinations':'Island places and travel inspiration',services:'Shared journeys and private transfers',blog:'Stories and travel advice',testimonials:'Traveller experiences','customer-feedback':'Review customer submissions for About Us',faqs:'Helpful answers', 'seo-management':'Metadata, redirects and search previews',
 'website-settings':'Contact, social links and driver community','integration-settings':'Existing delivery and service configuration','security-settings':'Authentication and account security','admin-users':'Invited administrators and permissions','audit-logs':'Trace changes and administrative actions','delivery-logs':'Email and SMS delivery history',notifications:'Your recent operational updates'};
export const contentPath=(row:Record<string,unknown>)=>slugPath(String(row.kind),String(row.slug||''));

export function recordPath(module:string,row:Record<string,unknown>){const trip=['shared-trips','private-trips'].includes(module);const route=trip&&row.kind==='private'?'private-trips':trip&&row.kind==='shared'?'shared-trips':module;return '/'+route+'?record='+encodeURIComponent(String(row.id));}

export const feedbackPageSize = 20;
const feedbackStates = ['pending', 'approved', 'rejected', 'unpublished', 'withdrawn'] as const;
const feedbackFilterSchema = z.enum([...feedbackStates, 'all']);
export type FeedbackFilter = z.infer<typeof feedbackFilterSchema>;
export function feedbackQueueQuery(status: unknown, page: unknown) {
    const parsed = feedbackFilterSchema.safeParse(status);
    const number = typeof page === 'string' && /^\d{1,5}$/.test(page) ? Number(page) : 1;
    return { status: parsed.success ? parsed.data : 'pending' as const, page: Math.max(1, Math.min(10000, number)) };
}
const feedbackQueueRowSchema = z.object({
    id: z.uuid(), public_name: z.string(), comment: z.string(), rating: z.number().int().min(1).max(5),
    status: z.enum(feedbackStates), revision: z.number().int().nonnegative(),
    submitted_at: z.iso.datetime({ offset: true }), updated_at: z.iso.datetime({ offset: true }), published_at: z.iso.datetime({ offset: true }).nullable(),
});
export const feedbackQueueDataSchema = z.object({ rows: z.array(feedbackQueueRowSchema).max(feedbackPageSize), count: z.number().int().nonnegative() });
export type FeedbackQueueRow = z.infer<typeof feedbackQueueRowSchema>;
export type FeedbackQueueData = z.infer<typeof feedbackQueueDataSchema>;
