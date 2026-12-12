/** Proposed commercial pricing for customer simulations; never a provider fee schedule. */
export type PricingSnapshot={version:'capstone-29';routingFee:number;fxSpread:number;cashBeforeSpread:number;targetCurrency:string;targetRate:number;spreadBps:number};
export function basisPoints(cents:number,bps:number){
 if(!Number.isSafeInteger(cents)||cents<0||!Number.isSafeInteger(bps)||bps<0||bps>10000)throw Error('Invalid pricing amount.');
 const product=cents*bps;if(!Number.isSafeInteger(product+5000))throw Error('Pricing amount is too large.');
 return Math.floor((product+5000)/10000);
}
export function proposedPricing(usd:number,investment:number,sourceCurrency:string,targetCurrency:string,targetRate:number){
 if(!Number.isSafeInteger(usd)||!Number.isSafeInteger(investment)||usd<100||investment<0||investment>usd||!Number.isFinite(targetRate)||targetRate<=0)throw Error('Invalid transfer pricing.');
 if(investment>0&&investment<1000)throw Error('Minimum investment allocation is USD 10. Choose cash only, increase the amount, or select a larger percentage.');
 const fee=usd<10000?300:basisPoints(usd,50),routingFee=basisPoints(investment,100),cashBeforeSpread=usd-investment,spreadBps=sourceCurrency===targetCurrency?0:75,fxSpread=basisPoints(cashBeforeSpread,spreadBps);
 const pricing:PricingSnapshot={version:'capstone-29',routingFee,fxSpread,cashBeforeSpread,targetCurrency,targetRate,spreadBps};
 return {fee,total:usd+fee+routingFee,cash:cashBeforeSpread-fxSpread,pricing};
}
