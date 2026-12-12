'use client';
import {createPortal} from 'react-dom';
import {useEffect,useId,useRef,useState,type CSSProperties} from 'react';
import {approximateLocation,glassDropWipeAt,glassWiperMotion,readWeather,rainBurst,weatherBurst,weatherBurstState,savedWeatherLocation,weatherUrl,windCycle,type ApproximateLocation,type WeatherReading,type WeatherScene} from '../lib/weather-appearance';

type Status='off'|'location'|'loading'|'active'|'location-error'|'weather-error';
type Preview='match'|'rain'|'wind';
type WeatherArea='screen'|'banner';
const areaKey='g4money.weatherArea';
const locationKey='g4money.approxWeatherLocation';
const messages:Record<Status,string>={
 off:'Live Weather is off.',
 location:'Waiting for location permission…',
 loading:'Checking current weather…',
 active:'Current conditions loaded.',
 'location-error':'Location unavailable. Check browser permissions or try the previews.',
 'weather-error':'Weather is temporarily unavailable. The seasonal scene stays active.'
};

export function useWeatherAppearance(){
 const [area,setArea]=useState<WeatherArea>('screen');
 useEffect(()=>{
  try{if(localStorage.getItem(areaKey)==='banner')setArea('banner');}catch{}
 },[]);
 const chooseArea=(next:WeatherArea)=>{
  setArea(next);
  try{localStorage.setItem(areaKey,next);}catch{}
 };
 const [location,setLocation]=useState<ApproximateLocation|null>(null);
 const [status,setStatus]=useState<Status>('off');
 const [reading,setReading]=useState<WeatherReading|null>(null);
 const attempt=useRef(0);
 useEffect(()=>{
  const recover=()=>{
   let saved:ApproximateLocation|null=null;
   try{saved=savedWeatherLocation(localStorage.getItem(locationKey));}catch{}
   attempt.current++;
   setLocation(saved);setReading(null);setStatus(saved?'loading':'off');
  };
  const sync=(e:StorageEvent)=>{if(e.key===locationKey||e.key===null)recover();};
  recover();
  window.addEventListener('storage',sync);
  return ()=>{attempt.current++;window.removeEventListener('storage',sync);};
 },[]);
 const enable=()=>{
  const id=++attempt.current;
  if(!navigator.geolocation){setStatus('location-error');return;}
  setStatus('location');setReading(null);setLocation(null);
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(id!==attempt.current)return;
   try{
    const rounded=approximateLocation(coords.latitude,coords.longitude);
    try{localStorage.setItem(locationKey,JSON.stringify(rounded));}catch{}
    setLocation(rounded);setStatus('loading');
   }
   catch{setStatus('location-error');}
  },()=>{if(id===attempt.current)setStatus('location-error');},{timeout:12000,maximumAge:600000,enableHighAccuracy:false});
 };
 const disable=()=>{
  attempt.current++;
  try{localStorage.removeItem(locationKey);}catch{}
  setLocation(null);setReading(null);setStatus('off');
 };
 useEffect(()=>{
  if(!location)return;
  let active=true,lastAttempt=0;
  const locationAttempt=attempt.current;
  let request:AbortController|undefined;
  async function update(){
   if(!active||document.visibilityState==='hidden'||request||Date.now()-lastAttempt<15*60_000)return;
   lastAttempt=Date.now();
   const controller=new AbortController();request=controller;
   const timer=window.setTimeout(()=>controller.abort(),8000);
   try{
    const response=await fetch(weatherUrl(location!),{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('Weather unavailable.');
    const current=readWeather(await response.json());
    if(active&&attempt.current===locationAttempt){setReading(current);setStatus('active');}
   }catch{if(active&&attempt.current===locationAttempt){setReading(null);setStatus('weather-error');}}
   finally{window.clearTimeout(timer);request=undefined;}
  }
  void update();
  const timer=window.setInterval(update,60_000);
  document.addEventListener('visibilitychange',update);
  return ()=>{active=false;request?.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',update);};
 },[location]);
 return {reading,status,enable,disable,area,chooseArea};
}
export type WeatherAppearanceValue=ReturnType<typeof useWeatherAppearance>;

export function WeatherControls({weather,preview,onPreview}:{
 weather:WeatherAppearanceValue;preview:Preview;onPreview:(next:Preview)=>void;
}){
 const {reading,status,enable,disable,area,chooseArea}=weather;
 const enabling=status==='location'||status==='loading';
 return <div className="g4-weather-controls">
  <h3>Live Weather</h3>
  <p>Allow approximate location to match the weather animation to current conditions. Your browser saves only the rounded location and sends it to Open-Meteo for weather. Turn off Live Weather to clear the saved location.</p>
  <div className="g4-weather-actions">
   {!enabling&&<button type="button" className="g4-trace-button" onClick={enable}>{status==='off'?'Use my location for weather':'Update weather location'}</button>}
   {status!=='off'&&<button type="button" className="g4-trace-button" onClick={disable}>Turn off Live Weather</button>}
  </div>
  <p className="fine" role="status">{reading
   ? (reading.scene==='rain'?'Rain detected':reading.scene==='wind'?'Wind detected':'Seasonal scene')+' · wind '+Math.round(reading.wind)+' mph, gusts '+Math.round(reading.gust)+' mph.'
   :messages[status]}{enabling?' You can cancel at any time.':''}</p>
  <div className="field">
   <label htmlFor="g4-weather-area">Weather effect area</label>
   <select id="g4-weather-area" value={area} onChange={e=>chooseArea(e.currentTarget.value==='banner'?'banner':'screen')}>
    <option value="screen">Whole screen</option>
    <option value="banner">Home banner only</option>
   </select>
  </div>
  <div className="field">
   <label htmlFor="g4-weather-preview">Weather preview</label>
   <select id="g4-weather-preview" value={preview} onChange={e=>{
    const v=e.currentTarget.value;
    onPreview(v==='rain'||v==='wind'?v:'match');
   }}>
    <option value="match">Match weather</option>
    <option value="rain">Rain and wiper (demo)</option>
    <option value="wind">Wind gusts (demo)</option>
   </select>
   <small>{area==='screen'?'Demo effects play across the screen until you leave Appearance or choose Match weather.':'Demo effects play inside the preview panel.'} No location is needed.</small>
  </div>
  <p className="fine">Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>.</p>
 </div>;
}

// Close-up water beads: irregular silhouettes, transparent centers and soft reflected light.
const glassBeadShapes=[
 'M-6.1 -3.5C-5.2 -6 -2.6 -6.9 .3 -6.2C4 -6.1 6.1 -3.7 6.3 -.7C6.8 2.6 4.8 5.7 1.4 6.1C-2.1 6.7 -5.9 4.8 -6.3 1.8C-6.8 -.1 -6.9 -1.8 -6.1 -3.5Z',
 'M-6.1 -2.1C-5.5 -4.2 -3.6 -5.1 -1.2 -5.3C.8 -5.3 2.1 -6 4.3 -4.8C6.7 -3.8 7.1 -.8 6.4 1.5C5.8 4.7 3.7 6.6 .4 6.4C-3.4 6.3 -7.4 3.2 -6.1 -2.1Z',
 'M-4.9 -4.4C-3.2 -6.7 -.6 -6.4 1.8 -5.3C4.6 -4.2 6 -2.1 6.1 1C5.8 4.2 3.7 6.3 .7 6.1C-2.7 6.1 -5.8 3.8 -5.6 .4C-5.9 -1.3 -5.7 -3.1 -4.9 -4.4Z',
 'M-6.7 -3.9C-4.5 -6.2 -1.8 -5.5 .2 -4.6C1.9 -3.8 3 -5.2 4.5 -4.7C7.7 -3.9 7.9 .3 6.2 3.1C4.4 5.6 1.8 6.4 -1.5 5.8C-5.1 5.3 -7.2 3.4 -7.6 .5C-7.8 -1 -7.7 -2.5 -6.7 -3.9Z',
] as const;

function RainGlass({fullscreen=false,demo=false}:{fullscreen?:boolean;demo?:boolean}){
 const lensId='g4-droplet-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const panel=useRef<SVGSVGElement|null>(null);
 const [width,setWidth]=useState(420);
 useEffect(()=>{
  const el=panel.current;
  if(!el)return;
  const measure=()=>{
   const {width:w,height:h}=el.getBoundingClientRect();
   if(w>0&&h>0)setWidth(Math.round(280*w/h));
  };
  measure();
  if(typeof ResizeObserver==='undefined'){
   window.addEventListener('resize',measure);return ()=>window.removeEventListener('resize',measure);
  }
  const observer=new ResizeObserver(measure);
  observer.observe(el);return ()=>observer.disconnect();
 },[]);
 const c=rainBurst,cycle=c.seconds+'s',pivotX=width/2;
 const bladeMotion=glassWiperMotion(c);
 const bladeTip=Math.max(336,Math.round(Math.hypot(pivotX,c.pivotY))+10);
 const drops=Array.from({length:fullscreen?Math.max(28,Math.min(110,Math.round(width/8))):36},(_,i)=>{
  const x=width*(.027+.946*((i*0.61803399+.14)%1));
  const y=10+((i*0.41421356+.22)%1)*252;
  const drift=Math.min(268-y,i%5===0?(demo?11:22):1.5+(i%5)*.8);
  const scale=i%9===0?1.25+(i%4)*.12:.29+((i*13)%17)*.048;
  const shape=(i%11===0?3:i%3),tilt=((i*53)%48)-24;
  const appear=(i*17%10)/100;
  const wiped=glassDropWipeAt(x,y,drift,pivotX,c);
  return {x,y,drift,scale,shape,tilt,appear,wiped};
 }).filter(({x,y,drift,wiped})=>{
  const radius=Math.hypot(x-pivotX,c.pivotY-y-drift*wiped);
  return radius>42&&radius<bladeTip-4&&wiped>c.sweepStart&&wiped<c.sweepEnd;
 });
 return <svg className="g4-weather-rain-pane" ref={panel} viewBox={`0 0 ${width} 280`} preserveAspectRatio="none" focusable="false">
  <defs>
   <radialGradient id={lensId+'-body'} cx="49%" cy="56%" r="61%">
    <stop offset="0%" stopColor="#f2f2ef" stopOpacity=".15"/>
    <stop offset="45%" stopColor="#dcdfde" stopOpacity=".24"/>
    <stop offset="69%" stopColor="#a4a8a9" stopOpacity=".43"/>
    <stop offset="84%" stopColor="#384047" stopOpacity=".56"/>
    <stop offset="100%" stopColor="#1e2429" stopOpacity=".68"/>
   </radialGradient>
   <radialGradient id={lensId+'-light'} cx="31%" cy="10%" r="44%" gradientTransform="translate(0 .036) scale(1 .64)">
    <stop offset="0%" stopColor="#fff" stopOpacity=".96"/>
    <stop offset="37%" stopColor="#f7f8f5" stopOpacity=".75"/>
    <stop offset="100%" stopColor="#f7f8f5" stopOpacity="0"/>
   </radialGradient>
   <radialGradient id={lensId+'-bounce'} cx="68%" cy="89%" r="42%" gradientTransform="translate(0 .267) scale(1 .7)">
    <stop offset="0%" stopColor="#fdfdf9" stopOpacity=".89"/>
    <stop offset="47%" stopColor="#ecefeb" stopOpacity=".53"/>
    <stop offset="100%" stopColor="#ecefeb" stopOpacity="0"/>
   </radialGradient>
   {glassBeadShapes.map((d,i)=><g id={lensId+'-shape-'+i} key={i}>
    <path className="g4-rain-bead" fill={`url(#${lensId}-body)`} d={d}/>
    <path fill={`url(#${lensId}-light)`} d={d}/>
    <path fill={`url(#${lensId}-bounce)`} d={d}/>
   </g>)}
  </defs>
  <g className="g4-weather-glass">
   {drops.map(({x,y,drift,scale,shape,tilt,appear,wiped},i)=><g key={i} transform={`translate(${x} ${y})`} opacity="0">
    <animate attributeName="opacity" values="0;0;.96;.90;0;0" keyTimes={`0;${(appear+.001).toFixed(4)};${(appear+.32/c.seconds).toFixed(4)};${(wiped-.022/c.seconds).toFixed(6)};${(wiped+.048/c.seconds).toFixed(6)};1`} dur={cycle} repeatCount="indefinite"/>
    <g>
     <animateTransform attributeName="transform" type="translate" from="0 0" to={`0 ${drift}`} dur={cycle} repeatCount="indefinite"/>
     <g transform={`rotate(${tilt}) scale(${scale})`}>
      <use href={`#${lensId}-shape-${shape}`}/>
     </g>
    </g>
   </g>)}
  </g>
  <g transform={`translate(${pivotX} ${c.pivotY})`}>
   <g className="g4-weather-wiper" transform={`rotate(${c.startAngle})`}>
    <animateTransform attributeName="transform" type="rotate" values={bladeMotion.values} keyTimes={bladeMotion.keyTimes} dur={cycle} repeatCount="indefinite"/>
    <path className="g4-wiper-shadow" d={`M1 1Q5 -30 2 -45V-${bladeTip-2}`}/>
    <path className="g4-wiper-arm" d="M0 1L2 -18L0 -42V-111"/>
    <path className="g4-wiper-blade" d={`M0 -40Q-2 -55 0 -80V-${bladeTip}`}/>
    <path className="g4-wiper-edge" d={`M-1.7 -42Q-3.7 -55 -1.7 -80V-${bladeTip-2}`}/>
    <path className="g4-wiper-arm-glint" d="M-1 -4L.8 -18L-1 -39"/>
   </g>
  </g>
 </svg>;
}

function WindRibbons({demo}:{demo:boolean}){
 const id='g4-wind-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 return <div className="g4-weather-gusts" data-demo={demo?'true':'false'} style={{
  '--wind-cycle':(demo?windCycle.demoSeconds:windCycle.seconds)+'s'
 } as CSSProperties}>
  {[{y:10,width:54,delay:0},{y:39,width:66,delay:.12},{y:65,width:46,delay:.24}].map(({y,width,delay},i)=>
   <svg key={i} viewBox="0 0 440 120" className="g4-weather-gust" focusable="false" style={{
    '--wy':y+'%','--width':width+'%','--phase':delay+'s','--flight':(14500/width)+'%'
   } as CSSProperties}>
    <defs><linearGradient id={id+i}>
     <stop offset="0" stopColor="var(--wind-ink)" stopOpacity="0"/>
     <stop offset=".38" stopColor="var(--wind-light)" stopOpacity=".88"/>
     <stop offset=".75" stopColor="var(--wind-ink)" stopOpacity=".60"/>
     <stop offset="1" stopColor="var(--wind-ink)" stopOpacity="0"/>
    </linearGradient></defs>
    <g fill={`url(#${id+i})`}>
     <path d="M13 64C30 83 55 84 88 71c37-15 53-42 101-46 29-3 48 6 72 4 23-1 39-11 53-29-6 22-29 36-53 38-24 3-44-6-71-3-42 4-63 29-98 43C52 94 27 87 13 64Z"/>
     <path d="M66 104c50-9 65-35 105-45 32-9 64 1 104-9 28-7 43-21 77-25 26-3 53 3 73-8-15 17-46 14-73 18-33 5-49 19-77 25-38 9-72 0-102 8-39 11-59 33-107 36Z" opacity=".64"/>
     <path d="M158 96c36-13 62-6 94-18 26-10 51-28 82-26-30 5-53 24-79 32-31 9-62 6-97 12Z" opacity=".42"/>
    </g>
    <g transform={i===1?'translate(335 56) scale(.72)':'translate(208 54) scale(.54)'}>
     <g className="g4-wind-leaf">
      <path d="M-9 2C-7-7 2-7 12-12 12-1 7 7-1 8c-4 0-7-2-8-6Z"/>
      <path className="g4-wind-vein" d="M-12 9C-6 6 0 0 7-5"/>
     </g>
    </g>
   </svg>)}
 </div>;
}

const burstEpochs=new Map<string,number>();
function burstEpoch(key:string,now:number){
 const cached=burstEpochs.get(key);
 if(cached!==undefined)return cached;
 let epoch=now;
 try{
  const stored=Number(sessionStorage.getItem('g4money.weatherBurst.'+key));
  if(stored>0&&stored<=now)epoch=stored;
  else sessionStorage.setItem('g4money.weatherBurst.'+key,String(now));
 }catch{}
 burstEpochs.set(key,epoch);return epoch;
}
function useWeatherBurst(scene:WeatherScene,demo:boolean,motion:boolean){
 const [visible,setVisible]=useState(false);
 useEffect(()=>{
  if(!motion){setVisible(false);return;}
  const period=demo?weatherBurst.demoPeriodMs:weatherBurst.periodMs;
  const epoch=burstEpoch((demo?'demo-':'live-')+scene,Date.now());
  let timer:number|undefined;
  const update=()=>{
   window.clearTimeout(timer);
   if(document.hidden){setVisible(false);return;}
   const state=weatherBurstState(Date.now(),epoch,period);
   setVisible(state.visible);
   timer=window.setTimeout(update,state.nextMs);
  };
  update();
  document.addEventListener('visibilitychange',update);
  return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',update);};
 },[scene,demo,motion]);
 return visible;
}

export function WeatherSceneView({scene,motion,fullscreen=false,demo=false}:{scene:WeatherScene;motion:boolean;fullscreen?:boolean;demo?:boolean}){
 const visible=useWeatherBurst(scene,demo,motion);
 if(!visible)return null;
 return <div className="g4-season-scene g4-weather-scene" data-weather={scene} aria-hidden="true">
  <div className="g4-weather-sky"/>
  {motion&&<div className="g4-weather-moving">
   {scene==='rain'?<RainGlass fullscreen={fullscreen} demo={demo}/>:<WindRibbons demo={demo}/>}
  </div>}
 </div>;
}

export function WeatherViewport({scene,motion,demo=false}:{scene:WeatherScene|null|undefined;motion:boolean;demo?:boolean}){
 const [mounted,setMounted]=useState(false);
 useEffect(()=>{setMounted(true);},[]);
 if(!mounted||!scene||!motion)return null;
 return createPortal(<div className="g4-weather-viewport" aria-hidden="true">
  <WeatherSceneView key={scene} scene={scene} motion={motion} fullscreen demo={demo}/>
 </div>,document.body);
}
