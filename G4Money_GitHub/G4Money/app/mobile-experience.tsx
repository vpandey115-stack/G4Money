'use client';
import {useEffect,useState} from 'react';
import {keyboardIsOpen,mobilePlatform} from '../lib/mobile';

type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};

export default function MobileExperience(){
 const [offline,setOffline]=useState(false);
 const [platform,setPlatform]=useState<'ios'|'android'|'other'>('other');
 const [standalone,setStandalone]=useState(false);
 const [install,setInstall]=useState<InstallEvent|null>(null);
 useEffect(()=>{
  const root=document.documentElement;
  setPlatform(mobilePlatform(navigator.userAgent,navigator.maxTouchPoints));
  const query=window.matchMedia('(display-mode: standalone)');
  const checkStandalone=()=>setStandalone(query.matches||!!(navigator as Navigator&{standalone?:boolean}).standalone);
  checkStandalone();
  query.addEventListener('change',checkStandalone);
  const network=()=>setOffline(!navigator.onLine);
  network();window.addEventListener('online',network);window.addEventListener('offline',network);
  const viewport=document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const previousViewport=viewport?.content;
  const v=viewport||document.createElement('meta');
  v.name='viewport';
  // Keep browser zoom available for accessibility.
  v.content='width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content';
  if(!viewport)document.head.appendChild(v);
  const owned:HTMLElement[]=[];
  const meta=(name:string,content:string)=>{
   if(document.querySelector('meta[name="'+name+'"]'))return;
   const el=document.createElement('meta');el.name=name;el.content=content;document.head.appendChild(el);owned.push(el);
  };
  const link=(rel:string,href:string)=>{
   if(document.querySelector('link[rel="'+rel+'"]'))return;
   const el=document.createElement('link');el.rel=rel;el.href=href;document.head.appendChild(el);owned.push(el);
  };
  link('manifest','/g4-app/manifest.webmanifest');
  link('apple-touch-icon','/g4-app/apple-touch-icon.png');
  meta('apple-mobile-web-app-capable','yes');
  meta('apple-mobile-web-app-status-bar-style','default');
  meta('apple-mobile-web-app-title','G4Money');
  const visual=window.visualViewport;
  const keyboard=()=>{
   const active=document.activeElement;
   const editing=active instanceof HTMLTextAreaElement||
    (active instanceof HTMLInputElement&&!['checkbox','radio','button','submit','range'].includes(active.type))||
    (active instanceof HTMLElement&&active.isContentEditable);
   const height=visual?.height||window.innerHeight;
   root.dataset.g4Keyboard=keyboardIsOpen(window.innerHeight,height,visual?.scale||1,editing)?'open':'closed';
   root.style.setProperty('--g4-visible-height',height+'px');
   animations();
  };
  keyboard();
  visual?.addEventListener('resize',keyboard);visual?.addEventListener('scroll',keyboard);
  window.addEventListener('resize',keyboard);
  document.addEventListener('focusin',keyboard);document.addEventListener('focusout',keyboard);
  function animations(){
   const pause=document.hidden||root.dataset.g4Keyboard==='open';
   document.querySelectorAll<SVGSVGElement>('.g4-season-viewport svg,.g4-weather-viewport svg').forEach(svg=>{
    if(pause)svg.pauseAnimations();else svg.unpauseAnimations();
   });
   root.dataset.g4Hidden=document.hidden?'true':'false';
  };
  document.addEventListener('visibilitychange',animations);
  const installer=(e:Event)=>{e.preventDefault();setInstall(e as InstallEvent);};
  const installed=()=>{setInstall(null);checkStandalone();};
  window.addEventListener('beforeinstallprompt',installer);
  window.addEventListener('appinstalled',installed);
  // Network-only: never cache authenticated pages, provider responses or transfers.
  if('serviceWorker' in navigator&&window.isSecureContext)
   navigator.serviceWorker.getRegistration('/').then(existing=>{
    if(existing&&[existing.active,existing.waiting,existing.installing].some(worker=>worker&&new URL(worker.scriptURL).pathname!=='/g4-sw.js'))return;
    return navigator.serviceWorker.register('/g4-sw.js',{scope:'/',updateViaCache:'none'});
   }).catch(()=>{});
  return ()=>{
   window.removeEventListener('online',network);window.removeEventListener('offline',network);
   window.removeEventListener('beforeinstallprompt',installer);window.removeEventListener('appinstalled',installed);
   query.removeEventListener('change',checkStandalone);
   visual?.removeEventListener('resize',keyboard);visual?.removeEventListener('scroll',keyboard);
   window.removeEventListener('resize',keyboard);
   document.removeEventListener('focusin',keyboard);document.removeEventListener('focusout',keyboard);
   document.removeEventListener('visibilitychange',animations);
   delete root.dataset.g4Keyboard;delete root.dataset.g4Hidden;root.style.removeProperty('--g4-visible-height');
   if(viewport)viewport.content=previousViewport||'';else v.remove();
   owned.forEach(el=>el.remove());
  };
 },[]);
 return <>
  {offline&&<div className="g4-mobile-offline" role="status">You’re offline. Reconnect before sending a transfer or requesting fresh market data.</div>}
  {!standalone&&platform!=='other'&&<details className="g4-mobile-install">
   <summary>Add G4Money to your phone</summary>
   {install?<button type="button" onClick={async()=>{
    try{await install.prompt();await install.userChoice;}catch{}finally{setInstall(null);}
   }}>Install G4Money</button>:<p>{platform==='ios'
    ?'In Safari, open Share, then choose Add to Home Screen. Enable Open as Web App if shown.'
    :'In Chrome, open the browser menu and choose Install app or Add to Home screen.'}</p>}
   <p>Your account stays the same. An internet connection is needed for transfers and current quotes.</p>
  </details>}
 </>;
}
