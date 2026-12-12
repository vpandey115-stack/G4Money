import {validDay,type MarketSeries} from './market-data.ts';

export type PriceObservation={key:string;day:string;priceMicros:number;changeMicros:number;percent:number;source:'purchase'|'tracking-start'|'daily-close'};
export type PriceTracking={
 id:string;symbol:string;kind:'purchase'|'allocation';startedAt:string;startDay:string;
 basisPriceMicros:number;basisPriceDate:string|null;principalCents:number;fictionalBasis:boolean;
 points:PriceObservation[];latestPriceMicros:number|null;latestPriceDate:string|null;checkedAt:string|null;
 status:'current'|'waiting'|'unavailable'|'review';missingEarlierPrices:boolean;
};
export function newYorkDay(date:Date){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(x=>[x.type,x.value]));
 return `${p.year}-${p.month}-${p.day}`;
}
export function priceTracking(input:Omit<PriceTracking,'points'|'startDay'|'latestPriceMicros'|'latestPriceDate'|'checkedAt'|'status'|'missingEarlierPrices'>,quote?:MarketSeries):PriceTracking{
 const date=new Date(input.startedAt);
 if(!Number.isFinite(date.getTime())||!Number.isSafeInteger(input.basisPriceMicros)||input.basisPriceMicros<=0)throw Error('Invalid investment chart baseline.');
 const startDay=newYorkDay(date),basis=input.basisPriceMicros;
 const points:PriceObservation[]=[{key:startDay+'|start',day:startDay,priceMicros:basis,changeMicros:0,percent:0,source:input.kind==='purchase'?'purchase':'tracking-start'}];
 const verified=quote?.provider==='twelve-data'&&quote.symbol===input.symbol;
 const review=Boolean(verified&&quote.error?.includes('review'));
 // Never backdate performance to a price that predates the purchase/tracking
 // date. A closing price newer than the reviewed execution-price date may
 // appear on the purchase date; these are daily observations, not tick times.
 const later=verified&&!review?quote.bars.filter(b=>validDay(b.day)&&b.day>=startDay&&(!input.basisPriceDate||b.day>input.basisPriceDate)):[];
 for(const bar of later){points.push({key:bar.day+'|close',day:bar.day,priceMicros:bar.priceMicros,changeMicros:bar.priceMicros-basis,percent:(bar.priceMicros-basis)*100/basis,source:'daily-close'});}
 const missingEarlierPrices=Boolean(later.length&&Date.parse(later[0].day+'T00:00:00Z')-Date.parse(startDay+'T00:00:00Z')>7*86400000);
 // The immutable starting point stays visible when the feed fails, but it is
 // never promoted to an accurate current market price.
 const status=review?'review':!verified||quote.stale?'unavailable':later.length?'current':'waiting';
 return {...input,startDay,points,latestPriceMicros:status==='current'?later.at(-1)!.priceMicros:null,latestPriceDate:verified?quote.asOf:null,checkedAt:verified?quote.checkedAt:null,status,missingEarlierPrices};
}
export function centredPriceDomain(basisMicros:number,points:PriceObservation[]):[number,number]{
 const distance=Math.max(Math.round(basisMicros*.03),10000,...points.map(p=>Math.abs(p.priceMicros-basisMicros))),pad=Math.ceil(distance*1.1);
 return [(basisMicros-pad)/1000000,(basisMicros+pad)/1000000];
}
export function priceGradientOffset(basisMicros:number,points:PriceObservation[]){
 const prices=points.map(p=>p.priceMicros),high=Math.max(basisMicros,...prices),low=Math.min(basisMicros,...prices);
 return high===low?.5:(high-basisMicros)/(high-low);
}
