export type WeatherScene='rain'|'wind';
export type ApproximateLocation={latitude:number;longitude:number};
export type WeatherReading={scene:WeatherScene|null;wind:number;gust:number;code:number;observedAt:number};
const rainCodes=new Set([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]);

export function approximateLocation(latitude:number,longitude:number):ApproximateLocation{
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)throw Error('Invalid location.');
 return {latitude:Math.round(latitude*10)/10,longitude:Math.round(longitude*10)/10};
}
export function weatherUrl(location:ApproximateLocation):URL {
 const point=approximateLocation(location.latitude,location.longitude);
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 url.search=new URLSearchParams({
  latitude:String(point.latitude),longitude:String(point.longitude),
  current:'weather_code,wind_speed_10m,wind_gusts_10m',
  wind_speed_unit:'mph',timeformat:'unixtime'
 }).toString();
 return url;
}
export function readWeather(payload:unknown,now=Date.now()):WeatherReading {
 const c=(payload as {current?:Record<string,unknown>}|null)?.current;
 if(!c)throw Error('Weather reading missing.');
 const {weather_code:code,wind_speed_10m:wind,wind_gusts_10m:gust,time}=c;
 if(typeof code!=='number'||!Number.isInteger(code)||code<0||code>99||
    typeof wind!=='number'||!Number.isFinite(wind)||wind<0||
    typeof gust!=='number'||!Number.isFinite(gust)||gust<0||
    typeof time!=='number'||!Number.isFinite(time)||time<=0)throw Error('Weather reading invalid.');
 const observedAt=time*1000;
 if(observedAt>now+30*60_000||observedAt<now-60*60_000)throw Error('Weather reading is not current.');
 const windy=wind>=20||gust>=30;
 return {scene:rainCodes.has(code)?'rain':windy?'wind':null,wind,gust,code,observedAt};
}

// Shared by the glass droplets and blade so the cleared area follows the sweep.
export const rainCycle={seconds:110,pivotX:210,pivotY:306,startAngle:90,endAngle:-90,sweepStart:108.4/110,sweepEnd:108.96/110,returnStart:109.27/110,returnEnd:109.83/110} as const;
export const rainPreview={...rainCycle,seconds:9,sweepStart:4.5/9,sweepEnd:5.06/9,returnStart:5.37/9,returnEnd:5.93/9} as const;
export const windCycle={seconds:110,demoSeconds:9,burstSeconds:1.8} as const;
export type RainCycle=typeof rainCycle|typeof rainPreview|typeof rainBurst;

export function savedWeatherLocation(raw:string|null):ApproximateLocation|null{
 if(!raw)return null;
 try{
  const p=JSON.parse(raw) as Partial<ApproximateLocation>|null;
  if(typeof p?.latitude!=='number'||typeof p.longitude!=='number')return null;
  return approximateLocation(p.latitude,p.longitude);
 }catch{return null;}
}
// One shared set of angular samples gives the blade soft starts and stops.
const sweepSteps=[0,0.043,0.15,0.31,0.5,0.69,0.85,0.957,1] as const;
export function glassWiperMotion(c:RainCycle){
 const span=c.endAngle-c.startAngle,n=sweepSteps.length-1;
 const sweep=sweepSteps.map(p=>c.startAngle+span*p);
 const times=(start:number,end:number)=>sweepSteps.map((_,i)=>start+(end-start)*i/n);
 return {
  values:[c.startAngle,...sweep,...sweep.slice().reverse(),c.startAngle].join(';'),
  keyTimes:[0,...times(c.sweepStart,c.sweepEnd),...times(c.returnStart,c.returnEnd),1].join(';')
 };
}

export function glassDropWipeAt(x:number,y:number,drift:number,pivotX:number=rainCycle.pivotX,c:RainCycle=rainCycle):number{
 let t=c.sweepStart;
 const n=sweepSteps.length-1;
 for(let i=0;i<7;i++){
  const angle=Math.atan2(x-pivotX,c.pivotY-y-drift*t)*180/Math.PI;
  const p=Math.max(0,Math.min(1,(angle-c.startAngle)/(c.endAngle-c.startAngle)));
  let k=1;
  while(k<n&&sweepSteps[k]<p)k++;
  const progress=(k-1+(p-sweepSteps[k-1])/(sweepSteps[k]-sweepSteps[k-1]))/n;
  t=c.sweepStart+progress*(c.sweepEnd-c.sweepStart);
 }
 return t;
}

// Shared wall-clock gate. Re-entering a page must not start another burst.
export const weatherBurst={periodMs:110000,visibleMs:2000,demoPeriodMs:110000} as const;
export function weatherBurstState(now:number,epoch:number,periodMs:number=weatherBurst.periodMs){
 const elapsed=Math.max(0,now-epoch),phase=elapsed%periodMs;
 return {visible:phase<weatherBurst.visibleMs,phase,
  nextMs:Math.max(1,(phase<weatherBurst.visibleMs?weatherBurst.visibleMs:periodMs)-phase)};
}
export const rainBurst={...rainPreview,seconds:2,sweepStart:.70/2,sweepEnd:1.13/2,returnStart:1.28/2,returnEnd:1.71/2} as const;
