'use client';

import {useEffect,useRef} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {ArrowUpRight,Check,X} from 'lucide-react';

const dismissalKey='mahimaps:shared-taxi-welcome';
export function SharedTaxiWelcome(){
 const dialog=useRef<HTMLDialogElement>(null);
 const pathname=usePathname();
 useEffect(()=>{
  if(pathname.startsWith('/account')||pathname.startsWith('/login')||pathname.startsWith('/auth'))return;
  try{if(sessionStorage.getItem(dismissalKey))return}catch{/* Storage may be unavailable in private browsing. */}
  const element=dialog.current;if(!element)return;
  const previous=document.activeElement as HTMLElement|null;
  const overflow=document.body.style.overflow;
  element.showModal();document.body.style.overflow='hidden';
  return()=>{element.close();document.body.style.overflow=overflow;previous?.focus({preventScroll:true})};
 },[pathname]);
 function close(){try{sessionStorage.setItem(dismissalKey,'dismissed')}catch{}dialog.current?.close();document.body.style.overflow=''}
 return <dialog ref={dialog} className="shared-welcome" aria-labelledby="shared-welcome-title" aria-describedby="shared-welcome-description" onCancel={event=>{event.preventDefault();close()}} onClick={event=>{if(event.target===event.currentTarget){const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)close()}}}>
  <button className="welcome-close" aria-label="Close Shared Taxi introduction" onClick={close} autoFocus><X size={21}/></button>
  <div className="welcome-intro"><div><p className="eyebrow">A BETTER WAY TO TRAVEL TOGETHER</p><h2 id="shared-welcome-title">Share the ride.<br/>See more of Sri Lanka.</h2><p id="shared-welcome-description">Going the same way? Share a vehicle and the journey cost. Tell us your plans — our local team personally arranges the details.</p><div className="welcome-actions"><Link href="/shared-taxi#request" className="button gold" onClick={close}>Request a Shared Taxi<ArrowUpRight size={18}/></Link><Link href="/shared-taxi" className="text-link" onClick={close}>How it works <ArrowUpRight size={16}/></Link></div></div>
  <ul className="welcome-benefits">{['Compatible travel plans, brought together','Multiple pickup locations in one journey','A personalized quotation before you confirm','Organized by the MahiMaps local team'].map(text=><li key={text}><Check size={17}/><span>{text}</span></li>)}</ul></div>
  <div className="welcome-bottom"><div className="welcome-photo"><Image src="/assets/images/galle-fort-hero.jpg" alt="Explore the historic ramparts of Galle Fort" fill sizes="(max-width:700px) 90vw, 45vw"/><span className="glass-panel">Good journeys are better shared.</span></div><div className="welcome-steps"><p className="eyebrow">YOUR JOURNEY, SIMPLY ARRANGED</p><ol><li>Send your route and travel date.</li><li>We coordinate drivers and fellow travellers.</li><li>Review your quotation and confirm.</li></ol><p>Every journey is arranged on request. Your booking is confirmed after you accept the quotation.</p></div></div>
 </dialog>
}
