export const fxPairs=['USD/INR','USD/GBP','USD/EUR','USD/CAD','USD/ZAR'] as const;
export type FxPair=typeof fxPairs[number];
export type FxRate={symbol:FxPair;rate:string;asOf:number;fetchedAt:number;stale:boolean;error?:string};
export function parseFxRate(value:any,symbol:FxPair,now=Date.now()):FxRate{
 if(value?.symbol!==symbol||typeof value.rate!=='number'||!Number.isFinite(value.rate)||value.rate<0.000001||value.rate>1000000||!Number.isSafeInteger(value.timestamp)||value.timestamp<1577836800||value.timestamp*1000>now+60000)throw Error('Invalid exchange-rate response.');
 return {symbol,rate:value.rate.toFixed(9),asOf:value.timestamp*1000,fetchedAt:now,stale:now-value.timestamp*1000>300000};
}
export function fxFreshness(q:FxRate,now=Date.now()):FxRate{return {...q,stale:q.stale||now-q.asOf>300000||now-q.fetchedAt>120000};}
/** USD/target rate rounded by provider to nine decimals; conversion rounds once to minor units. */
export function convertFx(amount:string,rate:string,inverse=false){
 if(! /^\d{1,9}(\.\d{1,2})?$/.test(amount)||! /^\d{1,7}\.\d{9}$/.test(rate))return null;
 const [whole,fraction='']=amount.split('.'),minor=BigInt(whole)*BigInt("100")+BigInt(fraction.padEnd(2,'0')),scaled=BigInt(rate.replace('.',''));
 if(scaled<=BigInt("0"))return null;const numerator=inverse?minor*BigInt("1000000000"):minor*scaled,denominator=inverse?scaled:BigInt("1000000000"),converted=(numerator+denominator/BigInt("2"))/denominator;
 return `${converted/BigInt("100")}.${String(converted%BigInt("100")).padStart(2,'0')}`;
}
