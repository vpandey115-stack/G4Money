'use client';
import {createPortal} from 'react-dom';
import {useEffect,useState,useId,type CSSProperties} from 'react';
import {activeSeason,appearanceFrom,isSignaturePalette,atmosphereFrom,atmosphereSeason,type Atmosphere,type Appearance,type Palette,type SignaturePalette,type Season} from '../lib/seasonal-appearance';
import {useWeatherAppearance,WeatherControls,WeatherSceneView,WeatherViewport} from './weather-appearance';
import type {WeatherScene} from '../lib/weather-appearance';
const atmosphereKey='g4money.seasonalAtmosphere';
const motionKey='g4money.seasonalMotion';
const storageKey='g4money.seasonalAppearance';
const labels={classic:'Classic',spring:'Spring',summer:'Summer',fall:'Fall',winter:'Winter',cyberpunk:'Cyberpunk',grid:'Grid'};

export function useSeasonalAppearance(){
 const weather=useWeatherAppearance();
 const [atmosphere,setAtmosphere]=useState<Atmosphere>('auto');
 const [motion,setMotion]=useState(true);
 const [mode,setMode]=useState<Appearance>('auto');
 const [season,setSeason]=useState<ReturnType<typeof activeSeason>>('classic');
 useEffect(()=>{
  let preference:Appearance='auto';
  const apply=()=>{
   const next=activeSeason(preference);
   setSeason(next);
   if(next==='classic')delete document.documentElement.dataset.g4Season;
   else document.documentElement.dataset.g4Season=next;
  };
  const load=()=>{
   try{preference=appearanceFrom(localStorage.getItem(storageKey));}catch{}
   setMode(preference);apply();
  };
  const change=(event:Event)=>{
   preference=appearanceFrom((event as CustomEvent<Appearance>).detail);
   setMode(preference);apply();
  };
  const readMotion=()=>{
   try{setMotion(localStorage.getItem(motionKey)!=='off');setAtmosphere(atmosphereFrom(localStorage.getItem(atmosphereKey)));}catch{}
  };
  const storage=(event:StorageEvent)=>{
   if(event.key===storageKey||event.key===null)load();
   if(event.key===atmosphereKey||event.key===motionKey||event.key===null)readMotion();
  };
  load();readMotion();
  const timer=window.setInterval(apply,30000);
  document.addEventListener('visibilitychange',apply);
  window.addEventListener('storage',storage);
  window.addEventListener('g4-season-change',change);
  return ()=>{
   window.clearInterval(timer);
   document.removeEventListener('visibilitychange',apply);
   window.removeEventListener('storage',storage);
   window.removeEventListener('g4-season-change',change);
   delete document.documentElement.dataset.g4Season;
  };
 },[]);
 const choose=(next:Appearance)=>{
  try{localStorage.setItem(storageKey,next);}catch{}
  window.dispatchEvent(new CustomEvent('g4-season-change',{detail:next}));
 };
 const chooseMotion=(enabled:boolean)=>{
  setMotion(enabled);
  try{localStorage.setItem(motionKey,enabled?'on':'off');}catch{}
 };
 const chooseAtmosphere=(next:Atmosphere)=>{
  setAtmosphere(next);
  try{localStorage.setItem(atmosphereKey,next);}catch{}
 };
 return {mode,season,choose,motion,chooseMotion,weather,atmosphere,chooseAtmosphere};

}

const scenes:Record<Season,string>={spring:'Blossom drift',summer:'Firefly evening',fall:'Autumn leaves',winter:'Quiet snowfall'};
type ParticleProps=CSSProperties&Record<`--${string}`,string>;
const gridRoutes=[
 'M-40 664H210V566H476V738H1240',
 'M1240 708H1010V496H846V616H-40',
 'M84 840V685H360V762H788V840',
 'M1110 -40V158H1170V354H1018V840',
] as const;
const cityRoute='M-100 646H1300';
function SignatureScene({theme,motion}:{theme:SignaturePalette;motion:boolean}){
 const id='g4-signature-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 return <div className="g4-signature-world" data-world={theme} aria-hidden="true">
  <svg viewBox="0 0 1200 800" preserveAspectRatio="none" focusable="false">
   <defs>
    <linearGradient id={id+'-city'} x1="0" y1="0" x2="0" y2="1">
     <stop offset="0" stopColor="#e676ed" stopOpacity=".25"/><stop offset="1" stopColor="#611d7c" stopOpacity=".05"/>
    </linearGradient>
   </defs>
   {theme==='grid'?<>
    <g className="g4-grid-floor">
     {Array.from({length:13},(_,i)=><path key={'v'+i} d={`M${600+(i-6)*48} 410L${600+(i-6)*205} 800`}/>)}
     {[430,458,496,548,616,700,799].map(y=><path key={y} d={`M0 ${y}H1200`}/>)}
    </g>
    {gridRoutes.map((path,i)=><g key={path} className={'g4-grid-runner g4-grid-runner-'+i}>
     <path className="g4-grid-route" d={path}/>
     {motion&&<>
      <path className="g4-cycle-trail" d={path} pathLength="1" strokeDasharray=".085 .915" strokeDashoffset=".085">
       <animate attributeName="stroke-dashoffset" from=".085" to="-.915" dur={12+i*2+'s'} begin={-i*3+'s'} repeatCount="indefinite"/>
      </path>
      <g className="g4-cycle-body">
       <animateMotion path={path} dur={12+i*2+'s'} begin={-i*3+'s'} rotate="auto" repeatCount="indefinite"/>
       <path d="M-12 0H8L4 -3H-6Z" className="g4-cycle-hull"/>
       <path d="M-4 -3L1 -6L5 -3" className="g4-cycle-rider"/>
       <circle cx="-8" cy="1" r="3"/><circle cx="6" cy="1" r="3"/>
      </g>
     </>}
    </g>)}
   </>:<>
    <g className="g4-neon-skyline" fill={`url(#${id}-city)`}>
     {Array.from({length:14},(_,i)=>{
      const x=i*93-24,y=570+(i*37)%116,w=48+(i*13)%31;
      return <g key={i}>
       <path d={`M${x} 800V${y}H${x+w}V800M${x+w*.5} ${y}V${y-18}`}/>
       {[0,1,2].map(row=><path className="g4-neon-window" key={row} d={`M${x+10} ${y+20+row*27}h${w-20}`}/>)}
      </g>;
     })}
    </g>
    <g className="g4-neon-sign"><path d="M1068 475H1162V534H1068Z"/><path d="M1084 493h19m10 0h32m-61 23h61"/></g>
    {motion&&<>
     {[0,1,2].map(i=><g className="g4-neon-transit" key={i} transform={`translate(0 ${i*49})`}>
      <g>
       <animateMotion path={cityRoute} dur={19+i*4+'s'} begin={-i*8+'s'} repeatCount="indefinite"/>
       <path className="g4-transit-trail" d="M-80 0H0"/>
       <path d="M-12 0L-6 -3H10L15 0Z"/>
      </g>
     </g>)}
     {Array.from({length:9},(_,i)=><rect className="g4-neon-mote" key={i} x={70+(i*173)%1070} y={130+(i*97)%410} width="2" height="7" style={{'--mote-delay':-i*1.7+'s'} as CSSProperties}/>)}
    </>}
   </>}
  </svg>
 </div>;
}
export function SeasonalScene({season,motion,weatherScene,demo=false}:{season:Palette;motion:boolean;weatherScene?:WeatherScene|null;demo?:boolean}){
 if(weatherScene)return <WeatherSceneView scene={weatherScene} motion={motion} demo={demo}/>;
 if(season==='classic')return null;
 if(isSignaturePalette(season))return <SignatureScene theme={season} motion={motion}/>;
 return <div className="g4-season-scene" data-scene={season} aria-hidden="true">
  <div className="g4-season-glow"/>
  {motion&&Array.from({length:18},(_,i)=>{
   const depth=i%3,seconds=8+(i*7)%13;
   const style:ParticleProps={
    '--particle-x':(5+(i*41)%94)+'%',
    '--particle-size':(depth===0?18:depth===1?12:7)+'px',
    '--particle-duration':seconds+'s',
    '--particle-delay':-(0.7+((i*173)%900)/100*seconds/10)+'s',
    '--particle-drift':(i%2===0?1:-1)*(18+(i*23)%56)+'px',
    '--particle-opacity':String(depth===0?.74:depth===1?.62:.45),
    '--particle-glow':depth===0?'3px':'1px'
   };
   return <span className="g4-season-particle" style={style} key={i}><i/></span>;
  })}
 </div>;
}
export function SeasonalViewport({season,motion,weatherScene,atmosphere}:Pick<ReturnType<typeof useSeasonalAppearance>,'season'|'motion'|'atmosphere'>&{weatherScene?:WeatherScene|null}){
 const [mounted,setMounted]=useState(false);
 useEffect(()=>setMounted(true),[]);
 const effect=atmosphereSeason(atmosphere,season);
 if(!mounted||!motion||weatherScene||!effect)return null;
 return createPortal(<div className="g4-season-viewport" aria-hidden="true">
  <SeasonalScene season={effect} motion={motion}/>
 </div>,document.body);
}

export function SeasonalAppearance({mode,season,choose,motion,chooseMotion,weather,atmosphere,chooseAtmosphere}:ReturnType<typeof useSeasonalAppearance>){
 const [preview,setPreview]=useState<'match'|'rain'|'wind'>('match');
 const weatherScene=preview==='match'?weather.reading?.scene:preview;
 const fullPreview=preview!=='match'&&weather.area==='screen';
 const effect=atmosphereSeason(atmosphere,season);
 const title=weatherScene==='rain'?'Rain on glass':weatherScene==='wind'?'Wind ribbons':season==='classic'?'Classic G4Money':isSignaturePalette(season)?labels[season]:scenes[season];
 return <section className="card g4-appearance-panel" aria-label="Workspace appearance">
  <h2>Workspace appearance</h2>
  {!fullPreview&&<SeasonalViewport season={season} motion={motion} atmosphere={atmosphere} weatherScene={weatherScene}/>}
  {fullPreview&&<WeatherViewport scene={weatherScene} motion={motion} demo/>}
  <div className="g4-season-preview" data-preview={season} data-weather-preview={weatherScene||undefined}>
   <SeasonalScene season={effect||season} motion={motion&&!fullPreview&&atmosphere!=='off'} weatherScene={weatherScene} demo={preview!=='match'}/>
   <div className="g4-season-preview-copy"><span>{preview==='match'?'APPEARANCE PREVIEW':'WEATHER DEMO'}</span><strong>{title}</strong></div>
  </div>
  <p>Choose a look for your workspace. Cyberpunk and Grid use dark surfaces. Classic and seasonal palettes follow your light or dark setting.</p>
  <div className="g4-palette-picks" role="group" aria-label="Signature themes">
   {([{id:'cyberpunk',name:'Cyberpunk',caption:'Magenta, ultraviolet and electric yellow'},{id:'grid',name:'Grid',caption:'Midnight blue and luminous cyan'}] as const).map(item=>
    <button type="button" key={item.id} data-style={item.id} aria-pressed={mode===item.id} onClick={()=>choose(item.id)}>
     <span className="g4-palette-swatch" aria-hidden="true"/><span><strong>{item.name}</strong><small>{item.caption}</small></span>
     <span className="g4-palette-check" aria-hidden="true">{mode===item.id?'✓':'›'}</span>
    </button>)}
  </div>
  <div className="field">
   <label htmlFor="g4-seasonal-appearance">Workspace theme</label>
   <select id="g4-seasonal-appearance" value={mode} onChange={e=>choose(appearanceFrom(e.target.value))}>
    <option value="auto">Automatic (U.S. seasons)</option>
    <option value="classic">Classic G4Money</option>
    <option value="spring">Spring · Sage and blossom</option>
    <option value="summer">Summer · Coastal blue</option>
    <option value="fall">Fall · Auburn and amber</option>
    <option value="winter">Winter · Frost and navy</option>
    <option value="cyberpunk">Cyberpunk</option>
    <option value="grid">Grid</option>
   </select>
   <small role="status">Current palette: {labels[season]}.</small>
  </div>
  <div className="field">
   <label htmlFor="g4-season-atmosphere">Background atmosphere</label>
   <select id="g4-season-atmosphere" value={atmosphere} onChange={e=>chooseAtmosphere(atmosphereFrom(e.currentTarget.value))}>
    <option value="auto">Automatic · matches the theme</option>
    <option value="spring">Spring · drifting blossoms</option>
    <option value="summer">Summer · fireflies</option>
    <option value="fall">Fall · falling leaves</option>
    <option value="winter">Winter · snow</option>
    <option value="off">Off</option>
   </select>
   <small>Grid uses light cycles; Cyberpunk uses a neon city. Seasonal choices apply to Classic and seasonal palettes. Off disables either atmosphere.</small>
  </div>
  <label className="g4-season-motion-setting"><input type="checkbox" checked={motion} onChange={e=>chooseMotion(e.target.checked)}/> Animate seasonal and weather effects</label>
  <p className="fine">Each theme keeps its own atmosphere. Rain or wind temporarily takes priority. Your device’s reduced-motion setting applies to both.</p>
  <p className="fine">Automatic follows U.S. calendar seasons in Eastern Time: March–May, June–August, September–November, and December–February. Your choice is saved in this browser.</p>
  <WeatherControls weather={weather} preview={preview} onPreview={setPreview}/>
 </section>;
}
