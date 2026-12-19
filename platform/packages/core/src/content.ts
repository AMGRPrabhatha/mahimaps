import {cache} from 'react';
import 'server-only';
import legacy from './legacy-content.json';
import { configured, db } from './server';
export type Content = {
    id?: string;
    kind: string;
    slug: string;
    title: string;
    summary: string;
    body: Section[];
    image_url?: string;
    image_alt?: string;
    category?: string;
    metadata: Record<string, unknown>;
    updated_at?: string;
    published_at?:string;
};
export type Section = {
    heading?: string;
    text?: string;
    items?: string[];
    image_url?:string;
    image_alt?:string;
};
export const brand = { name: 'MahiMaps', phone: '+94 74 359 2570', email: 'mahimapsinfo@gmail.com', whatsapp: 'https://wa.me/94743592570', address: 'Galle, Rathgama, Sri Lanka', facebook: 'https://www.facebook.com/share/1E5aVVFGKd/?mibextid=wwXIfr', instagram: 'https://www.instagram.com/mahimaps_?igsh=MTl1eWN0dmhsMzVzcw==' };
export const destinations: Content[] = [
    ["sigiriya", "Sigiriya", "destination-sigiriya.webp", "Discover Sri Lanka’s cultural heritage.", "Illustration of Sigiriya Lion Rock rising above a forest canopy"],
    ["ella", "Ella", "destination-ella.webp", "Slow down in the hill country.", "Illustration of Ella Gap seen from a tea-covered hillside"],
    ["mirissa", "Mirissa", "destination-mirissa.webp", "Make time for the south coast.", "Illustration of Mirissa’s palm-lined bay and sandy beach"],
    ["galle", "Galle", "destination-galle.webp", "Explore the fort and coastal streets.", "Illustration of Galle Fort’s lighthouse and coastal ramparts"],
    ["kandy", "Kandy", "destination-kandy.webp", "Discover the island’s cultural heart.", "Illustration of Kandy Lake seen from the surrounding hills"],
    ["yala", "Yala", "destination-yala.webp", "Plan a wildlife experience with our team.", "Illustration of a Sri Lankan leopard in the dry scrub at Yala"],
].map(([slug, title, img, summary, alt]) => ({ kind: 'destination', slug, title, summary, image_url: '/assets/images/' + img, image_alt: alt, body: [{ text: summary }], metadata: {} }));
// Generated tour cover illustrations for website defaults only. Published CMS entries keep their own media.
const fallbackTourCovers: Partial<Record<string, Pick<Content, 'image_url' | 'image_alt'>>> = {
    "sigiriya-dambulla": { image_url: "/assets/images/tour-sigiriya-lion-rock.webp", image_alt: "Illustration of Sigiriya Lion Rock rising above the forest canopy" },
    "kandy-highlands": { image_url: "/assets/images/tour-kandy-lake-temple.webp", image_alt: "Illustration of the Temple of the Sacred Tooth Relic beside Kandy Lake" },
    "ella-scenic-ride": { image_url: "/assets/images/tour-ella-nine-arch-bridge.webp", image_alt: "Illustration of the Nine Arch Bridge crossing a lush valley near Ella" },
};
export const fallbackTours: Content[] = legacy.tours.map(t => ({ kind: 'tour', slug: t.id, title: t.title.replace('Best of ', ''), summary: t.feature, image_url: t.image, image_alt: t.title, ...fallbackTourCovers[t.id], category: t.category, body: [{ heading: 'Your journey', text: t.feature }, { heading: 'Duration', text: t.duration }, { heading: 'Make it yours', text: 'Contact our local team to confirm the itinerary, inclusions, current price and availability before booking.' }], metadata: { duration: t.duration } }));
export const sharedFaqs = [{ question: 'Is my taxi confirmed when I submit a request?', answer: 'No. Our team manually arranges compatible journeys and drivers. We send you a personalized quotation, and confirm your booking separately after you accept.' }, { question: 'Will there be other pickups?', answer: 'Shared journeys may include other passengers and additional pickup and drop-off stops along a compatible route. Your quotation explains your proposed journey.' }, { question: 'How much luggage can I bring?', answer: 'Tell us your small and large bag counts when requesting. We check luggage capacity before confirming your vehicle.' }, { question: 'Can I request a child seat or accessible vehicle?', answer: 'Yes. Add your requirements to the form so our team can check suitable arrangements. Availability must be confirmed.' }, { question: 'Can I travel privately instead?', answer: 'Yes. Choose a private transfer for exclusive use of a vehicle. Return taxi arrangements are also available on request.' }];
export const fallbackServices: Content[] = [{ kind: 'service', slug: 'private-transfers', title: 'Private & airport transfers', summary: 'A comfortable beginning, a seamless onward journey.', image_url: '/assets/images/airport.jpg', body: [], metadata: {} }, { kind: 'service', slug: 'island-tours', title: 'Personalized island tours', summary: 'Your route, your pace, your interests.', image_url: '/assets/images/friends-together.webp', body: [], metadata: {} }, { kind: 'service', slug: 'vehicle-categories', title: 'Space for your people', summary: 'Explore our vehicle categories and tell us what you need.', image_url: '/assets/images/mini-van.webp', body: [], metadata: {} }];
const readEntries=cache(async(kind:string)=>{const{data,error}=await(await db()).from('content_entries').select('*').eq('kind',kind).eq('status','published').order('sort_order');if(error)throw new Error('Published content could not be loaded');return(data||[])as Content[]});
const bundledPublicContentEnabled=()=>process.env.MAHIMAPS_LOCAL_TESTING==='1'
    ||process.env.MAHIMAPS_BUNDLED_PUBLIC_CONTENT==='true';
const fallbackEntries=(kind:string)=>kind==='tour'?fallbackTours:kind==='destination'?destinations:kind==='service'?fallbackServices:[];
// Only use the curated site defaults in previews or when an operator opts in.
// Published CMS items replace matching bundled records and may append new ones.
function mergePublicContent<T>(baseline:T[], published:T[], key:(item:T)=>string):T[]{
 const overrides=new Map(published.map(item=>[key(item),item]));
 const restored=baseline.map(item=>{const id=key(item),replacement=overrides.get(id);overrides.delete(id);return replacement??item});
 return [...restored,...overrides.values()];
}
export async function entries(kind:string):Promise<Content[]>{
 const bundled=fallbackEntries(kind);
 if(!configured())return bundled;
 const published=await readEntries(kind);
 return bundledPublicContentEnabled()&&bundled.length?mergePublicContent(bundled,published,item=>item.slug):published;
}
const readSetting=cache(async(key:string)=>{const{data,error}=await(await db()).from('site_settings').select('value').eq('key',key).eq('public',true).maybeSingle();if(error)throw new Error('Website settings could not be loaded');return data?.value});
export async function setting<T>(key:string,fallback:T):Promise<T>{if(!configured())return fallback;const value=await readSetting(key);if(value===undefined||value===null)return fallback;if(typeof fallback==='object'&&!Array.isArray(fallback)&&typeof value==='object'&&!Array.isArray(value))return{...fallback,...value};return value;}
type GalleryPhoto={id:string;url:string;alt:string;title:string;caption:string;category:string;thumbnail_url?:string;thumbnail_position?:string};
const fallbackGallery=():GalleryPhoto[]=>legacy.gallery.map((g,i)=>({id:String(i),url:g.img,title:g.title,alt:g.title,caption:g.desc,category:g.category}));
type GalleryPresentation = "default" | "gallery-page" | "home-postcards";
type GalleryPageCover = Pick<GalleryPhoto, "url" | "alt"> & Partial<Pick<GalleryPhoto, "title" | "caption" | "thumbnail_position">> & { original: string };
const galleryPageCovers = new Map<string, GalleryPageCover>([
    ["Sigiriya Rock Fortress", {
        original: "/assets/images/sigiriya-fortress.webp",
        url: "/assets/images/gallery-beach-portrait-with-snake.webp",
        alt: "A person on a beach holding a large snake",
        title: "Beach Portrait with a Snake",
        thumbnail_position: "50% 29%",
        caption: "A person holds a snake on a beach with waves in the background.",
    }],
    ["Mirissa Beach", {
        original: "/assets/images/mirissa-beach.webp",
        url: "/assets/images/gallery-pilkington-point-haputale.webp",
        alt: "A hilltop shelter framed by trees above a distant valley",
        title: "Pilkington Point (Haputale)",
        caption: "A shaded shelter framed by trees, looking out across the valley.",
    }],
    ["Ella Hills", {
        original: "/assets/images/ella-nine-arch.webp",
        url: "/assets/images/gallery-painted-mask.webp",
        alt: "A painted red and orange mask against tree bark",
        title: "Pilkington Point (Haputale)",
        caption: "A red and orange decorative mask displayed against a tree trunk.",
    }],
    ["Galle Fort", {
        original: "/assets/images/galle.jpg",
        url: "/assets/images/gallery-mirissa-beach-stilt-fishers.webp",
        alt: "Stilt fishers in shallow water near a palm-lined shore",
        title: "Mirissa beach",
        caption: "People fishing from stilts just offshore, with palms along the beach.",
    }],
    ["Nine Arch Bridge", {
        original: "/assets/images/ella-nine-arch.webp",
        url: "/assets/images/gallery-nine-arch-bridge-photo.webp",
        alt: "The Nine Arch Bridge curving through a green valley",
        caption: "The stone railway arches sweep across a green valley.",
    }],
    ["Temple of the Tooth", {
        original: "/assets/images/kandy-temple.webp",
        url: "/assets/images/gallery-red-mosque-of-pettah.webp",
        alt: "Red-and-white facade of the Red Mosque of Pettah",
        title: "Red Mosque of Pettah",
        thumbnail_position: "50% 7%",
        caption: "Red-and-white patterned masonry, arched windows, and a clock above the entrance.",
    }],
    ["Mahi Map 1", {
        original: "/assets/tours/mahi 1.webp",
        url: "/assets/images/gallery-temple-of-the-sacred-tooth.webp",
        alt: "The Temple of the Sacred Tooth with white walls and strings of lights",
        title: "The Temple of the Sacred Tooth",
        caption: "Strings of lights trace the temple’s white walls and tiled pavilion.",
    }],
    ["Mahi Map 2", {
        original: "/assets/tours/mahi 2.webp",
        url: "/assets/images/gallery-coconut-tree-hill-mirissa.webp",
        alt: "A person with outstretched arms among coconut palms above the ocean",
        title: "Coconut Tree Hill, Mirissa",
        caption: "Coconut palms frame a red-soil hilltop above turquoise water.",
    }],
    ["Mahi Map 3", {
        original: "/assets/tours/mahi 3.webp",
        url: "/assets/images/gallery-buddhist-stupa-forested-hill.webp",
        alt: "A white stupa on a wooded hillside beneath a golden sky",
        title: "Buddhist stupa on a forested hill",
        caption: "Golden light catches the white stupa above the wooded hillside.",
    }],
    ["Mahi Map 4", {
        original: "/assets/tours/mahi 4.webp",
        url: "/assets/images/gallery-mirissa-shoreline-umbrella.webp",
        alt: "A white beach umbrella and chairs facing a rocky shoreline",
        title: "Mirissa, Sri Lanka.",
        caption: "Beach chairs and a white umbrella beside the waves.",
    }],
    ["Mahi Map 5", {
        original: "/assets/tours/mahi 5.webp",
        url: "/assets/images/gallery-galle-fort-coastal-walk.webp",
        alt: "People walking along a stone path beside the sea",
        title: "Galle Fort, Galle.",
        caption: "A stone walkway follows the coast between grassy ramparts and the sea.",
    }],
]);

function galleryWithFallback(presentation: GalleryPresentation, published: GalleryPhoto[] = []): GalleryPhoto[] {
    const fallback = fallbackGallery();
    const photos = published.length ? mergePublicContent(fallback, published, item => item.url) : fallback;
    if (presentation === "default") return photos;
    const untouchedFallback = new Set(fallback);
    if (presentation === "home-postcards") {
        // The bundled Ella and Nine Arch entries share a path. Give only the Home fallback Ella card its own scene.
        return photos.map(photo => untouchedFallback.has(photo)
            && photo.title === "Ella Hills" && photo.url === "/assets/images/ella-nine-arch.webp"
            ? { ...photo, url: "/assets/images/destination-ella.webp", alt: "Illustration of Ella Gap seen from a tea-covered hillside" }
            : photo);
    }
    // Resolve CMS precedence by original URL before choosing alternate art for this page.
    return photos.map(photo => {
        const cover = untouchedFallback.has(photo) ? galleryPageCovers.get(photo.title) : undefined;
        return cover && cover.original === photo.url ? {
            ...photo, url: cover.url, alt: cover.alt,
            title: cover.title ?? photo.title, caption: cover.caption ?? photo.caption,
            ...(cover.thumbnail_position ? { thumbnail_position: cover.thumbnail_position } : {}),
        } : photo;
    });
}
export async function gallery(presentation: GalleryPresentation = "default"):Promise<GalleryPhoto[]>{
 if(!configured())return galleryWithFallback(presentation);
 const {data,error}=await(await db()).from('media_assets').select('id,url,title,alt,caption,category,variants').eq('published',true).order('sort_order');
 if(error)throw new Error('Gallery could not be loaded');
 const published:GalleryPhoto[]=(data??[]).map(i=>({...i,thumbnail_url:i.variants?.thumbnail}));
 return bundledPublicContentEnabled()?galleryWithFallback(presentation,published):published;
}
export { legacy };
export async function faqItems(){
 const fallback=[...sharedFaqs,...legacy.faqs];
 if(!configured())return fallback;
 const published=(await entries('faq')).map(item=>({question:item.title,answer:item.summary}));
 return bundledPublicContentEnabled()?mergePublicContent(fallback,published,item=>item.question):published;
}
