import {env} from 'cloudflare:workers';
import {fxPairs,parseFxRate,fxFreshness,type FxPair,type FxRate} from './fx-data';
type Cache={data:string|null;next_refresh:number;lease_until:number};
export async function exchangeRates(){
 const configured=Boolean(env.TWELVEDATA_API_KEY?.trim());if(!configured)return {configured:false,provider:'Twelve Data',rates:[],errors:fxPairs.map(symbol=>({symbol,message:'Market data connection is not configured.'})),refreshSeconds:60};
 const db=env.DB!,time=Date.now(),provider='twelve-data-fx';
 async function pair(symbol:FxPair):Promise<{rate?:FxRate;error?:string}>{
  await db.prepare('INSERT OR IGNORE INTO g4_market_cache(provider,symbol) VALUES(?,?)').bind(provider,symbol).run();
  const row=await db.prepare('SELECT data,next_refresh,lease_until FROM g4_market_cache WHERE provider=? AND symbol=?').bind(provider,symbol).first<Cache>();
  const previous=()=>row?.data?fxFreshness(JSON.parse(row.data),time):undefined;
  if(row&&row.next_refresh>time){const rate=previous();return {rate,error:rate?.error||(!rate?'This pair is unavailable. Check provider access or retry after a minute.':undefined)};}
  const lease=time+20000,locked=await db.prepare('UPDATE g4_market_cache SET lease_until=? WHERE provider=? AND symbol=? AND lease_until<=? AND next_refresh<=?').bind(lease,provider,symbol,time,time).run();
  if(!locked.meta.changes)return {rate:previous(),error:row?.data?undefined:'Rate refresh in progress.'};
  try{
   // The same counters as stock charts: FX and stock requests share one total quota.
   for(const [window,limit] of [[60000,7],[86400000,700]]){const bucket=`twelve:${window}:${Math.floor(time/window)}`,r=await db.prepare('INSERT INTO g4_market_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 WHERE attempts<?').bind(bucket,time+window*2,limit).run();if(!r.meta.changes)throw Error('quota');}
   const url=new URL('https://api.twelvedata.com/exchange_rate');url.searchParams.set('symbol',symbol);url.searchParams.set('dp','9');url.searchParams.set('apikey',env.TWELVEDATA_API_KEY!.trim());
   const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error('provider');const raw=await response.text();if(raw.length>20000)throw Error('size');const rate=parseFxRate(JSON.parse(raw),symbol,time);
   await db.prepare('UPDATE g4_market_cache SET data=?,next_refresh=?,lease_until=0 WHERE provider=? AND symbol=? AND lease_until=?').bind(JSON.stringify(rate),time+60000,provider,symbol,lease).run();return {rate};
  }catch{
   const message='Current rate unavailable: provider access, market data or quota needs checking.',old=previous(),rate=old?{...old,stale:true,error:message}:undefined;
   await db.prepare('UPDATE g4_market_cache SET data=?,next_refresh=?,lease_until=0 WHERE provider=? AND symbol=? AND lease_until=?').bind(rate?JSON.stringify(rate):null,time+60000,provider,symbol,lease).run();return {rate,error:message};
  }
 }
 const results=await Promise.all(fxPairs.map(pair));return {configured:true,provider:'Twelve Data',rates:results.flatMap(r=>r.rate?[r.rate]:[]),errors:results.flatMap((r,i)=>r.error?[{symbol:fxPairs[i],message:r.error}]:[]),refreshSeconds:60,checkedAt:time};
}
