import Image from 'next/image';
import {HeroVideo} from './hero-video';
import {QuickRequest} from './quick-request';
export function HomeHero({title,description,image}:{title:string;description:string;image:string}){
 return <section className="container home-arrival" aria-labelledby="home-arrival-title"><div className="home-arrival-scene"><Image src={image} alt="Surfing at sunset on the Sri Lankan coast" fill priority sizes="(max-width:1400px) 100vw,1320px"/><HeroVideo poster={image}/><div className="home-arrival-copy"><p className="eyebrow">SRI LANKA, AT YOUR OWN PACE</p><h1 id="home-arrival-title">{title}</h1><p>{description}</p></div><span className="home-arrival-caption">Local knowledge. Shared journeys.</span></div><QuickRequest compact/></section>
}
