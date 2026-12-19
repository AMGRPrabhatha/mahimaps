'use client';
import {useEffect,useRef,useState} from 'react';
import {Pause,Play} from 'lucide-react';
import {homeHeroVideo} from './home-hero-media';
export function HeroVideo({poster}:{poster:string}){
 const video=useRef<HTMLVideoElement>(null),userPaused=useRef(false),visible=useRef(false),[playing,setPlaying]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>{
  const media=video.current;if(!media)return;
  const preference=matchMedia('(prefers-reduced-motion: reduce)');
  const sync=()=>{
   if(!visible.current||preference.matches||document.hidden||userPaused.current){media.pause();return}
   void media.play().then(()=>{if(!visible.current||preference.matches||document.hidden||userPaused.current)media.pause()}).catch(()=>{/* Keep the poster and manual play control when autoplay is blocked. */});
  };
  // Observe the scene, rather than handling scroll events or re-rendering on every frame.
  const observer=new IntersectionObserver(([entry])=>{visible.current=entry.isIntersecting;sync()},{threshold:0});
  observer.observe(media.parentElement||media);
  preference.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);
  return()=>{observer.disconnect();preference.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync);media.pause()};
 },[]);
 return <><video ref={video} className="home-arrival-video" poster={poster} muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1} hidden={failed} onPlaying={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onError={()=>setFailed(true)}><source src={homeHeroVideo} type="video/mp4"/></video>{!failed&&<button className="home-video-toggle" type="button" aria-label={playing?'Pause hero video':'Play hero video'} onClick={()=>{const media=video.current;if(!media)return;if(media.paused){userPaused.current=false;void media.play().catch(()=>setPlaying(false))}else{userPaused.current=true;media.pause()}}}><span className="home-video-glyph" aria-hidden="true">{playing?<Pause size={15}/>:<Play size={15}/>}</span></button>}</>;
}
