import {env} from 'cloudflare:workers';
import {demoStocks} from './g4-trading';
import {demoSeries,parseDailyPrices,series,type MarketSeries} from './market-data';
type Cache={data:string|null;next_refresh:number;lease_until:number};
export const marketConfigured=()=>Boolean(env.TWELVEDATA_API_KEY?.trim());
function cached(data:string,now:Date){const parsed:MarketSeries=JSON.parse(data),result=series(parsed.symbol,parsed.provider,parsed.bars,parsed.fetchedAt,parsed.checkedAt,now);return parsed.error?{...result,error:parsed.error,stale:true,canTrade:false}:result;}
export async function marketSeries(symbol:string,now=new Date()):Promise<MarketSeries>{
 if(!Object.hasOwn(demoStocks,symbol))throw Error('Choose a supported stock.');if(!marketConfigured())return demoSeries(symbol,now);
 const db=env.DB!,time=now.getTime(),provider='twelve-data';
 await db.prepare('INSERT OR IGNORE INTO g4_market_cache(provider,symbol) VALUES(?,?)').bind(provider,symbol).run();
 const row=await db.prepare('SELECT data,next_refresh,lease_until FROM g4_market_cache WHERE provider=? AND symbol=?').bind(provider,symbol).first<Cache>();
 if(row?.data&&row.next_refresh>time)return cached(row.data,now);
 const lease=time+30000,result=await db.prepare('UPDATE g4_market_cache SET lease_until=? WHERE provider=? AND symbol=? AND lease_until<=? AND next_refresh<=?').bind(lease,provider,symbol,time,time).run();
 if(result.meta.changes!==1){if(row?.data)return cached(row.data,now);throw Error('This quote is being refreshed. Try again shortly.');}
 try{
  // Shared limits protect the free classroom quota across profiles and Worker instances.
  for(const [window,limit] of [[60000,7],[86400000,700]]){const bucket=`twelve:${window}:${Math.floor(time/window)}`,r=await db.prepare('INSERT INTO g4_market_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 WHERE attempts<?').bind(bucket,time+window*2,limit).run();if(r.meta.changes!==1)throw Error('Quote refresh limit reached. Try again later.');}
  const url=new URL('https://api.twelvedata.com/time_series');url.searchParams.set('symbol',symbol);url.searchParams.set('interval','1day');url.searchParams.set('outputsize','120');url.searchParams.set('order','asc');url.searchParams.set('adjust','none');url.searchParams.set('apikey',env.TWELVEDATA_API_KEY!.trim());
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);let payload:any;try{const response=await fetch(url,{signal:controller.signal,redirect:'manual'});if(!response.ok)throw Error('The market data provider is unavailable.');const text=await response.text();if(text.length>200000)throw Error('The quote response was too large.');payload=JSON.parse(text);}finally{clearTimeout(timer);}
  const bars=parseDailyPrices(payload,symbol,now),next=series(symbol,provider,bars,now.toISOString(),now.toISOString(),now);if(bars.length>1&&Math.abs(bars.at(-1)!.priceMicros/bars.at(-2)!.priceMicros-1)>=.3){next.stale=true;next.canTrade=false;next.error='A large price change requires corporate action review.';}
  await db.batch([db.prepare('UPDATE g4_market_cache SET data=?,next_refresh=?,lease_until=0 WHERE provider=? AND symbol=? AND lease_until=?').bind(JSON.stringify(next),time+3600000,provider,symbol,lease),db.prepare('DELETE FROM g4_market_limits WHERE expires_at<?').bind(time)]);return next;
 }catch{
  const message='Market prices could not be verified. Retry after a minute.';let fallback:MarketSeries|null=null;if(row?.data)fallback={...cached(row.data,now),error:message,stale:true,canTrade:false};
  await db.prepare('UPDATE g4_market_cache SET data=?,next_refresh=?,lease_until=0 WHERE provider=? AND symbol=? AND lease_until=?').bind(fallback?JSON.stringify(fallback):null,time+60000,provider,symbol,lease).run();if(fallback)return fallback;throw Error(message);
 }
}
