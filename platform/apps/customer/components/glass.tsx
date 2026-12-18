import type {HTMLAttributes,ButtonHTMLAttributes,InputHTMLAttributes,SelectHTMLAttributes,DialogHTMLAttributes} from 'react';
export function GlassContainer({className='',...props}:HTMLAttributes<HTMLDivElement>){return <div className={'glass-surface glass-container '+className} {...props}/>}
export function GlassCard({className='',...props}:HTMLAttributes<HTMLElement>){return <article className={'glass-card '+className} {...props}/>}
export function GlassPanel({className='',...props}:HTMLAttributes<HTMLDivElement>){return <div className={'glass-panel '+className} {...props}/>}
export function GlassNavbar({className='',...props}:HTMLAttributes<HTMLDivElement>){return <div className={'glass-surface glass-navbar '+className} {...props}/>}
export function GlassButton({className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>){return <button className={'button glass-button '+className} {...props}/>}
export function GlassInput({className='',...props}:InputHTMLAttributes<HTMLInputElement>){return <input className={'glass-input '+className} {...props}/>}
export function GlassSelect({className='',...props}:SelectHTMLAttributes<HTMLSelectElement>){return <select className={'glass-input '+className} {...props}/>}
export function GlassModal({className='',...props}:DialogHTMLAttributes<HTMLDialogElement>){return <dialog className={'glass-modal '+className} {...props}/>}
export function GlassTabs({className='',...props}:HTMLAttributes<HTMLDivElement>){return <div className={'filter-pills '+className} {...props}/>}
