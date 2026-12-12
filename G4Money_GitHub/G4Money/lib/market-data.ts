import {demoStocks} from './g4-trading.ts';
import {portfolio,type Trade} from './g4-portfolio.ts';
export type PriceBar={day:string;priceCents:number;priceMicros:number};
export type MarketSeries={symbol:string;provider:'demo'|'twelve-data';currency:'USD';bars:PriceBar[];priceCents:number;priceMicros:number;asOf:string;fetchedAt:string;checkedAt:string;version:string;stale:boolean;canTrade:boolean;error?:string};
export const utcDay=(date=new Date())=>date.toISOString().slice(0,10);
export function validDay(value:unknown):value is string{return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&utcDay(new Date(value+'T00:00:00Z'))===value;}
export function previousDay(day:string){return utcDay(new Date(Date.parse(day+'T00:00:00Z')-86400000));}
export function completedMarketDay(now=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
 const day=`${p.year}-${p.month}-${p.day}`;return Number(p.hour)>=18?day:previousDay(day);
}
export function series(symbol:string,provider:MarketSeries['provider'],bars:PriceBar[],fetchedAt:string,checkedAt=fetchedAt,now=new Date()):MarketSeries{
 const last=bars.at(-1)!;if(!last)throw Error('No closing prices available.');
 const stale=now.getTime()-Date.parse(last.day+'T00:00:00Z')>8*86400000||now.getTime()-Date.parse(checkedAt)>26*3600000;
 return {symbol,provider,currency:'USD',bars,priceCents:last.priceCents,priceMicros:last.priceMicros,asOf:last.day,fetchedAt,checkedAt,version:provider==='demo'?'fictional-prices-v1':`${provider}-daily-v1:${symbol}:${last.day}:${last.priceMicros}`,stale,canTrade:!stale};
}
export function demoSeries(symbol:string,now=new Date()):MarketSeries{
 if(!Object.hasOwn(demoStocks,symbol))throw Error('Choose a supported stock.');
 const priceCents=demoStocks[symbol].priceCents,bars=[{day:utcDay(now),priceCents,priceMicros:priceCents*10000}];
 return series(symbol,'demo',bars,now.toISOString(),now.toISOString(),now);
}
// Validate provider metadata, dates and cents. Never turn errors into zero prices.
export function parseDailyPrices(payload:any,symbol:string,now=new Date()):PriceBar[]{
 if(!Object.hasOwn(demoStocks,symbol)||payload?.status!=='ok'||payload?.meta?.symbol!==symbol||payload.meta.currency!=='USD'||payload.meta.interval!=='1day'||!Array.isArray(payload.values)||payload.values.length>500)throw Error('The provider did not return valid USD daily prices.');
 const cutoff=completedMarketDay(now),seen=new Set<string>(),bars:PriceBar[]=[];
 for(const v of payload.values){if(!validDay(v?.datetime)||seen.has(v.datetime))throw Error('The provider returned invalid price dates.');seen.add(v.datetime);if(v.datetime>utcDay(now))throw Error('The provider returned a future price.');
  const priceMicros=decimalPriceMicros(v.close),priceCents=Number((BigInt(priceMicros)+BigInt("5000"))/BigInt("10000"));if(v.datetime<=cutoff)bars.push({day:v.datetime,priceCents,priceMicros});
 }
 if(!bars.length)throw Error('No completed daily prices were returned.');return bars.sort((a,b)=>a.day.localeCompare(b.day)).slice(-120);
}
export type DatedTrade=Trade&{created:string};
export function markedPortfolio(trades:Trade[],quotes:Record<string,MarketSeries>){
 const holdings=portfolio(trades),rows=Object.entries(holdings).map(([symbol,h])=>{const q=quotes[symbol]?.provider==='twelve-data'?quotes[symbol]:null,valueCents=q&&!q.stale?marketValueCents(h.sharesMicro,q.priceMicros):null,profitCents=valueCents===null?null:valueCents-h.costCents;return {symbol,...h,valueCents:h.sharesMicro===0?0:valueCents,profitCents:h.sharesMicro===0?0:profitCents,percent:h.sharesMicro===0?0:profitCents===null?null:h.costCents?profitCents*100/h.costCents:0,quote:q||null};});
 const complete=rows.every(r=>r.valueCents!==null),costCents=rows.reduce((n,r)=>n+r.costCents,0),realizedCents=rows.reduce((n,r)=>n+r.realizedCents,0),valueCents=complete?rows.reduce((n,r)=>n+r.valueCents!,0):null,profitCents=valueCents===null?null:valueCents-costCents;
 return {rows,costCents,realizedCents,valueCents,profitCents,totalProfitCents:profitCents===null?null:profitCents+realizedCents,percent:profitCents===null?null:costCents?profitCents*100/costCents:0,complete};
}
export function performanceHistory(trades:DatedTrade[],quotes:Record<string,MarketSeries>,now=new Date()){
 if(!trades.length)return [];const today=utcDay(now),first=trades.reduce((day,t)=>t.created.slice(0,10)<day?t.created.slice(0,10):day,today),start=utcDay(new Date(now.getTime()-89*86400000)),days=new Set([today]);
 Object.values(quotes).forEach(q=>q.bars.forEach(b=>{if(b.day>=first&&b.day>=start&&b.day<=today)days.add(b.day);}));
 return [...days].sort().filter(day=>day>=first).map(day=>{const relevant=trades.filter(t=>t.created.slice(0,10)<=day),marks:Record<string,MarketSeries>={};for(const [symbol,q] of Object.entries(quotes)){if((day===today&&q.stale)||q.error?.includes('review'))continue;const bars=q.bars.filter(b=>b.day<=day);if(bars.length)marks[symbol]={...q,priceCents:bars.at(-1)!.priceCents,priceMicros:bars.at(-1)!.priceMicros,stale:false};}const p=markedPortfolio(relevant,marks);return {day,valueCents:p.valueCents,costCents:p.costCents,profitCents:p.profitCents,realizedCents:p.realizedCents,totalProfitCents:p.totalProfitCents,complete:p.complete};});
}
export function allocationValue(principalCents:number,basisPriceMicros:number,priceMicros:number){const divisor=BigInt(basisPriceMicros),valueCents=Number((BigInt(principalCents)*BigInt(priceMicros)+divisor/BigInt("2"))/divisor),profitCents=valueCents-principalCents;return {valueCents,profitCents,percent:principalCents?profitCents*100/principalCents:0};}
export function priceJump(series:MarketSeries,from:string){return series.bars.some((bar,i)=>i>0&&bar.day>=from&&Math.abs(bar.priceMicros/series.bars[i-1].priceMicros-1)>=.3);}
// Exact six-decimal USD prices and six-decimal share quantities; cents round down
// for values/sales and up for buys. Input precision beyond six decimals is rejected.
export function decimalPriceMicros(value:unknown){if(typeof value!=='string'||!/^\d{1,7}(\.\d{1,6})?$/.test(value))throw Error('The provider returned an invalid closing price.');const [whole,fraction='']=value.split('.'),micros=Number(BigInt(whole)*BigInt("1000000")+BigInt(fraction.padEnd(6,'0')));if(micros<10000||micros>1000000000000)throw Error('The provider returned an invalid closing price.');return micros;}
export function marketValueCents(sharesMicro:number,priceMicros:number){return Number(BigInt(sharesMicro)*BigInt(priceMicros)/BigInt("10000000000"));}
export function buyAtPrice(symbol:string,budget:number,priceMicros:number){if(!Object.hasOwn(demoStocks,symbol)||!Number.isSafeInteger(budget)||budget<1||budget>10000000||!Number.isSafeInteger(priceMicros)||priceMicros<10000||priceMicros>1000000000000)throw Error('A valid stock, price and budget are required.');const numerator=BigInt(budget)*BigInt("10000000000"),sharesMicro=Number(numerator/BigInt(priceMicros)),cents=Number((BigInt(sharesMicro)*BigInt(priceMicros)+BigInt("9999999999"))/BigInt("10000000000"));if(sharesMicro<1||cents<1)throw Error('Amount is too small for this stock.');return {sharesMicro,cents,priceCents:Number((BigInt(priceMicros)+BigInt("5000"))/BigInt("10000")),priceMicros};}
export function sellAtPrice(symbol:string,sharesMicro:number,priceMicros:number){if(!Object.hasOwn(demoStocks,symbol)||!Number.isSafeInteger(sharesMicro)||sharesMicro<1||sharesMicro>100000000000000||!Number.isSafeInteger(priceMicros)||priceMicros<10000||priceMicros>1000000000000)throw Error('A valid stock, price and share quantity are required.');const cents=marketValueCents(sharesMicro,priceMicros);if(cents<1||!Number.isSafeInteger(cents))throw Error('Sell at least USD 0.01 of shares within the supported amount.');return {sharesMicro,cents,priceCents:Number((BigInt(priceMicros)+BigInt("5000"))/BigInt("10000")),priceMicros};}
