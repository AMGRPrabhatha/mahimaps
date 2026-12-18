import {ExploreHero,hasExploreHero} from '../../components/explore-hero';
import {Vehicles} from '../../components/vehicles';
import {contentMetadata,contentJsonLd,jsonLd} from '@mahimaps/core/seo.ts';
import {ContentDetails} from '../../components/content-details';
import {DestinationDetail} from '../../components/destination-detail';
import {TourDetail} from '../../components/tour-detail';
import {AboutFeedback} from '../../components/about-feedback';
import {feedbackPageNumber} from '@mahimaps/core/feedback.ts';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { entries, gallery, legacy, brand, faqItems, setting, type Content } from '@mahimaps/core/content.ts';
import { approvedInvite } from '@mahimaps/core/validation.ts';
import { PageIntro, FAQ, HowItWorks, Sections, CTA } from '../../components/public';
import { Collection, Gallery } from '../../components/collection';
import { EnquiryForm } from '../../components/enquiry-form';
import { RequestForm } from '../../components/request-form';
const titles: Record<string, string> = { about: 'Your local Sri Lanka travel partner', tours: 'Find your kind of adventure', destinations: 'One island. Endless discoveries.', gallery: 'Sri Lanka, through our lens', contact: 'Let’s talk about your journey', vehicles: 'Room for every kind of journey', faq: 'A little clarity before you go', 'how-it-works': 'From a plan to a personal journey', blog: 'The MahiMaps travel journal', 'driver-community': 'For Sri Lanka’s local drivers', 'privacy-policy': 'Privacy Policy', 'terms-and-conditions': 'Terms and Conditions', 'cancellation-policy': 'Cancellation Policy', 'shared-travel-terms': 'Shared Travel Terms', 'payment-and-refund-policy': 'Payment and Refund Policy' };
const descriptions: Record<string, string> = { about: 'Local expertise, personal service and journeys built around you. Get to know MahiMaps.', tours: 'Discover cultural, coastal, wildlife and personalized Sri Lanka tour packages. Confirm your itinerary and price with our local team.', destinations: 'Explore Sri Lanka’s coast, cultural heritage, wildlife and hill country with MahiMaps.', gallery: 'Explore the existing MahiMaps Sri Lanka travel gallery, from coastal journeys to hill country adventures.', contact: 'Contact MahiMaps in Galle, Sri Lanka for shared taxis, private transfers and tailored tours.', vehicles: 'Explore compact cars, sedans and spacious vans. All vehicles are arranged on request, subject to confirmation.' };
const policies: Record<string, string> = {
    'privacy-policy': 'We collect your account contact details and travel requirements to arrange journeys, provide support and keep necessary operational and financial records. Exact pickup details are shared privately with the assigned driver when needed for a confirmed booking. Other passengers cannot access your account, individual price or private details. Contact mahimapsinfo@gmail.com for data access, correction or deletion requests. Retention periods, provider disclosures and applicable jurisdiction must be approved by the business owner before launch.',
    'terms-and-conditions': 'Customers submit requirements. MahiMaps administrators arrange suitable drivers and travel plans manually. A request or accepted quotation alone does not confirm a trip. Your booking is confirmed separately by MahiMaps. Review your individual quotation, pickup details, inclusions and cancellation terms before accepting. Drivers are external providers and do not have MahiMaps platform accounts. Business entity, liability, governing law and consumer terms require owner and professional review before launch.',
    'shared-travel-terms': 'Shared journeys can include other passengers, multiple pickup and drop-off stops and an agreed pickup window. Declare every passenger, all luggage, child-seat and accessibility needs. Your personalized quotation describes your proposed arrangements. Material changes to accepted prices or travel details require a revised quotation and your explicit approval. Availability is subject to manual arrangement and confirmation.',
    'cancellation-policy': 'Request cancellation from your booking dashboard and explain the reason. MahiMaps reviews each request against the terms in your accepted quotation and confirms any applicable charges or refund. One passenger’s cancellation does not automatically cancel other passengers’ bookings. Revised journey arrangements or prices require explicit approval. No universal refund percentage is promised here.',
    'payment-and-refund-policy': 'The initial service supports cash and bank transfer records with manual confirmation by MahiMaps. Partial payments, outstanding balances and refunds are recorded against your independent booking. Follow the payment instructions in your personal quotation. MahiMaps does not collect raw card details. Online card payments remain disabled. Refund terms must be agreed in your accepted quotation.'
};
async function getDetail(parts: string[]) { const kind = parts[0] === 'tours' ? 'tour' : parts[0] === 'destinations' ? 'destination' : parts[0] === 'blog' ? 'blog' : parts[0] === 'services' ? 'service' : null; if (!kind || parts.length !== 2)
    return null; return (await entries(kind)).find(e => e.slug === parts[1]) ?? null; }
export async function generateMetadata({ params }: {
    params: Promise<{
        slug: string[];
    }>;
}): Promise<Metadata> { const { slug } = await params; const key = slug.join('/'); const detail = await getDetail(slug); const custom = detail ?? (await entries('page')).find(p => p.slug === key); if(custom)return contentMetadata(custom,'/'+key);return{title:titles[key]||'Page not found',description:descriptions[key]||`Explore ${titles[key]||'Sri Lanka'} with MahiMaps.`,alternates:{canonical:'/'+key},...(policies[key]?{robots:{index:false,follow:true}}:{})};}

export default async function Page({ params, searchParams }: {
    params: Promise<{
        slug: string[];
    }>;
    searchParams: Promise<{ feedbackPage?: string | string[] }>;
}) {
    const { slug } = await params;
    const key = slug.join('/');
    const detail = await getDetail(slug);
    if (detail?.kind === 'service') {
        const paths: Record<string, string> = { 'private-transfers': '/private-transfers', 'shared-taxi': '/shared-taxi', 'island-tours': '/tours', 'vehicle-categories': '/vehicles' };
        if (paths[detail.slug])
            permanentRedirect(paths[detail.slug]);
    }
    if (detail)
        return <Detail item={detail} path={'/' + key}/>;
    const custom = (await entries('page')).find(p => p.slug === key);
    if (custom&&!titles[key])
        return <><PageIntro title={custom.title} description={custom.summary}/><section className="section"><div className="container article"><Sections body={custom.body}/></div></section></>;
    if (!titles[key])
        notFound();
    let content: React.ReactNode;
    if (['tours', 'destinations', 'blog'].includes(key)) {
        const kind = key === 'tours' ? 'tour' : key === 'destinations' ? 'destination' : 'blog';
        content = <Collection items={await entries(kind)} kind={key as 'tours' | 'destinations' | 'blog'}/>;
    }
    else if (key === 'gallery')
        content = <Gallery photos={await gallery("gallery-page")}/>;
    else if (key === 'contact') {
        const contact = await setting('contact', brand);
        content = <div className="enquiry-split"><aside className="enquiry-story"><p className="eyebrow">REACH US DIRECTLY</p><h2>Real people.<br />Local knowledge.</h2><p><a href={'tel:' + contact.phone.replaceAll(' ', '')}>{contact.phone}</a></p><p><a href={'mailto:' + contact.email}>{contact.email}</a></p><p>{contact.address}</p><p><a className="text-link" href={brand.whatsapp}>Chat on WhatsApp</a></p><h3 style={{ marginTop: 35 }}>Business hours</h3><p>Monday – Friday: 9 AM – 8 PM<br />Saturday: 9 AM – 6 PM<br />Sunday: 9 AM – 5 PM</p><p>For urgent journey assistance, contact us on WhatsApp.</p></aside><EnquiryForm /></div>;
    }
    else if (key === 'about')
        content = custom?<><HowItWorks/><h2 id="faq-section">Everything you need to know.</h2><FAQ items={await faqItems()}/><CTA/></>:<><div className="about-story"><Image src="/assets/images/about-story-beach-net.webp" width={1280} height={853} sizes="(max-width:800px) 100vw, 48vw" alt="Four people pulling a line on a beach in front of breaking waves" className="about-story-photo" style={{height:"auto"}}/><div className="about-story-copy"><p className="eyebrow">OUR STORY</p><h2>From local passion<br />to island journeys.</h2><p>MahiMaps started with one simple mission: help travellers experience Sri Lanka safely, comfortably and authentically. Our family-led team combines local road knowledge, transparent service and personal planning.</p><p>Whether it’s a family holiday, a romantic getaway or a solo adventure, we tailor the route, pacing and destinations to your interests.</p><Link className="button" href="/tours">Explore our tours</Link></div></div><div className="section"><HowItWorks /></div><h2 id="faq-section">Everything you need to know.</h2><FAQ items={await faqItems()}/><div style={{ marginTop: 45 }}><CTA /></div></>;
    else if (key === 'vehicles')
        content = <><Vehicles items={legacy.vehicles}/><div id="booking" className="section booking-split"><aside className="booking-story"><p className="eyebrow">ROOM FOR YOUR PEOPLE</p><h2>Find the right space for the journey.</h2><p>Tell us who’s travelling and what you’re bringing. Our local team checks a suitable vehicle and sends a personal quotation.</p><Image src="/assets/images/vehicles-transfer-coastal-van.webp" alt="Illustrative silver van on a palm-lined Sri Lankan coastal road" width={1500} height={900} sizes="(max-width: 600px) calc(100vw - 36px), (max-width: 800px) calc(100vw - 48px), (max-width: 1400px) 45vw, 620px" className="rounded-photo"/></aside><RequestForm kind="private"/></div></>;
    else if (key === 'faq')
        content = <FAQ items={await faqItems()}/>;
    else if (key === 'how-it-works')
        content = <><HowItWorks /><p className="notice">No public driver or ride inventory. Our administrators speak privately with drivers, determine customer prices and confirm every journey. You see only your own booking and price.</p><CTA /></>;
    else if (key === 'driver-community') {
        const community = await setting('driver_community', { enabled: false, url: '' });
        content = <article className="article"><h2>Join our local driver network.</h2><p>Drivers remain external service providers. There are no driver registrations, logins or dashboards. Share your location, intended route, vehicle, available seats and expected charge with our team privately through the community.</p>{community.enabled && approvedInvite(community.url) ? <a href={community.url} className="button" rel="noreferrer" target="_blank">Join Our Driver Community</a> : <Link className="button" href="/contact">Contact the MahiMaps team</Link>}<p style={{ marginTop: 25 }}>Never post customer contact details or exact pickup addresses in a public community message.</p></article>;
    }
    else if(policies[key]&&process.env.INDEXING_ENABLED==='true'&&!custom)notFound();
    else
        content = <article className="article"><p className="notice">Policy draft for staging review. The business owner must approve legal terms, retention periods and applicable requirements before production bookings open.</p><p>{policies[key]}</p><p>Questions? <a href={'mailto:' + brand.email} className="text-link">Contact MahiMaps</a>.</p></article>;
    return <>{hasExploreHero(key)?<ExploreHero page={key} title={custom?.title||titles[key]} description={custom?.summary||descriptions[key]} content={custom}/>:<PageIntro title={custom?.title||titles[key]} description={custom?.summary||descriptions[key]}/>}<section className="section" id="page-content"><div className="container">{custom&&<Sections body={custom.body}/>} {policies[key]&&custom?null:content}</div></section>{key==='about'&&<AboutFeedback page={feedbackPageNumber((await searchParams).feedbackPage)}/>}</>;
}
async function Detail({ item, path }: {
    item: Content;
    path: string;
}) { const origin = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.mahimaps.com'; const data = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: origin }, { '@type': 'ListItem', position: 2, name: item.kind === 'tour' ? 'Tours' : item.kind === 'destination' ? 'Destinations' : item.kind==='service'?'Services':'Blog', item: origin + path.split('/').slice(0, 2).join('/') }, { '@type': 'ListItem', position: 3, name: item.title, item: origin + path }] }; const structuredData = <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd([data,...contentJsonLd(item,origin)]) }}/>; if(item.kind === 'destination') return <>{structuredData}<DestinationDetail item={item}/></>; if(item.kind === 'tour') return <>{structuredData}<TourDetail item={item}/></>; return <>{structuredData}<PageIntro title={item.title} description={item.summary}/><section className="section"><div className="container article">{item.image_url && <Image src={item.image_url} alt={item.image_alt || item.title} width={1200} height={800} priority/>}<Sections body={item.body}/><ContentDetails item={item}/><p className="notice">Confirm your itinerary, inclusions, current pricing and availability with our team before booking.</p><div className="enquiry-split detail-enquiry"><div><p className="eyebrow">MAKE IT YOURS</p><h2>Let’s plan your experience.</h2><p>Share your dates, interests and travel requirements. Our local team will help you shape the details and confirm a personal quotation.</p><Link className="text-link" href="/contact">Speak with MahiMaps ↗</Link></div><EnquiryForm category={item.kind === 'tour' ? 'tour' : item.kind === 'destination' ? 'destination' : 'general'} subject={'Enquiry: ' + item.title}/></div><div style={{ marginTop: 40 }}><Link className="text-link" href="/shared-taxi">Arrange your onward journey</Link> · <Link className="text-link" href="/destinations">Explore destinations</Link></div></div></section></>; }
