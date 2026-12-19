import Link from 'next/link';
import Image from 'next/image';
import { ClipboardList, MessagesSquare, MapPinned,MailCheck } from 'lucide-react';
import type { Content, Section } from '@mahimaps/core/content.ts';
import { SwipeRail } from './swipe-rail';
export function PageIntro({ title, description, kicker = 'EXPLORE WITH MAHIMAPS' }: {
    title: string;
    description?: string;
    kicker?: string;
}) { return <section className="page-intro"><div className="container"><nav className="breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link> / {title}</nav><p className="eyebrow">{kicker}</p><h1>{title}</h1>{description && <p>{description}</p>}</div></section>; }
export function Cards({ items, destinations = false }: {
    items: Content[];
    destinations?: boolean;
}) { return <SwipeRail className={`cards ${destinations ? 'four' : ''}`} label={destinations ? 'Places to explore' : 'Travel cards'}>{items.map(i => <Link href={i.kind === 'service' ? (({ 'private-transfers': '/private-transfers', 'shared-taxi': '/shared-taxi', 'island-tours': '/tours', 'vehicle-categories': '/vehicles' } as Record<string, string>)[i.slug] || `/services/${i.slug}`) : `/${i.kind === 'tour' ? 'tours' : i.kind === 'destination' ? 'destinations' : 'blog'}/${i.slug}`} key={i.slug} className={destinations ? 'destination-card' : 'card'}>{i.image_url && <Image src={i.image_url} alt={i.image_alt || i.title} width={600} height={440} sizes="(max-width: 600px) 100vw, (max-width: 1000px) 50vw, 33vw"/>}<div className={destinations ? '' : 'card-body'}>{!destinations && <p className="eyebrow">{i.category || 'CURATED FOR YOU'}</p>}<h3>{i.title}</h3><p>{i.summary}</p>{i.kind === 'tour' && <span className="text-link">Explore this journey</span>}</div></Link>)}</SwipeRail>; }
export const bookingSteps = [
    { icon: ClipboardList, title: 'Tell us your plans', text: 'Share your route, date, passengers and luggage. You can start before signing in.' },
    { icon: MessagesSquare, title: 'We arrange the details', text: 'Our local team finds compatible requests and a suitable driver, then sends your personal quotation.' },
    { icon: MailCheck, title: 'Your own quotation', text: 'Review your personal price, pickup plan and travel terms. Every booking remains independent.' },
    { icon: MapPinned, title: 'Confirm. Pack. Explore.', text: 'Accept your quotation. We confirm your journey separately and share your pickup details.' },
];
export function HowItWorks() { return <SwipeRail className="steps" label="How your booking works" variant="compact">{bookingSteps.map(({ icon: Icon, title, text }) => <article className="step" key={title}><div className="step-icon"><Icon size={23}/></div><h3>{title}</h3><p>{text}</p></article>)}</SwipeRail>; }
export function FAQ({ items }: {
    items: {
        question: string;
        answer: string;
    }[];
}) { return <div className="faq">{items.map(f => <details key={f.question}><summary>{f.question}</summary><p>{f.answer}</p></details>)}</div>; }
export function CTA({heading='Where will Sri Lanka take you?',description='Tell us your plans. We’ll take care of the journey.'}:{heading?:React.ReactNode;description?:React.ReactNode}={}) { return <div className="cta-banner"><div><p className="eyebrow" style={{ color: 'var(--accent-ink)' }}>A LITTLE PLANNING. A LOT OF POSSIBILITY.</p><h2>{heading}</h2><p>{description}</p></div><Link className="button gold" href="/shared-taxi#request">Request a Shared Taxi</Link></div>; }
export function Sections({ body }: {
    body: Section[];
}) { return <>{Array.isArray(body) && body.map((s, i) => <section key={i}>{s.heading && <h2>{s.heading}</h2>}{s.image_url&&<Image src={s.image_url} alt={s.image_alt||s.heading||''} width={1200} height={700} sizes="(max-width:800px) 100vw, 70vw"/>}{s.text && <p style={{ whiteSpace: 'pre-line' }}>{s.text}</p>}{Array.isArray(s.items) && <ul>{s.items.map((item, j) => <li key={j}>{item}</li>)}</ul>}</section>)}</>; }
export function TravelHero({title,description,image,alt,kicker,href='#request',label='Plan your journey',banner=false,bannerImageClassName}:{title:string;description:string;image:string;alt:string;kicker:string;href?:string;label?:string;banner?:boolean;bannerImageClassName?:string}){if(banner)return <section className="container service-banner-wrap" data-phone-hero="cover"><div className="service-banner"><Image className={bannerImageClassName ? `service-banner-photo ${bannerImageClassName}` : "service-banner-photo"} src={image} alt={alt} fill priority sizes="(max-width:1400px)100vw,1320px"/><div className="service-banner-copy glass-panel"><nav className="breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span>{kicker}</span></nav><p className="eyebrow">{kicker}</p><h1>{title}</h1><p className="lead">{description}</p><a className="button" href={href}>{label}<span aria-hidden="true">↗</span></a></div></div></section>;return <section className="container service-hero" data-phone-hero="split"><div className="service-hero-copy"><nav className="breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span>{kicker}</nav><p className="eyebrow">{kicker}</p><h1>{title}</h1><p className="lead">{description}</p><a className="button" href={href}>{label}<span aria-hidden="true">↗</span></a></div><div className="service-hero-image"><Image src={image} alt={alt} fill priority sizes="(max-width:800px)100vw,50vw"/></div></section>}
