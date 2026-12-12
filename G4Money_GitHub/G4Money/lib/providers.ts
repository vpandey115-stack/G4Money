/** Provider boundary: only simulated adapters are installed. Never infer live availability from UI settings. */
export interface PaymentProvider {mode:'simulation'|'live';settle(reference:string):{reference:string;status:'delivered'};}
export interface InvestmentProvider {mode:'simulation'|'live';execute(asset:string,cents:number):{reference:string;status:'executed'};}
export const payments:PaymentProvider={mode:'simulation',settle(reference){return {reference:'SIM-PAY-'+reference,status:'delivered'};}};
export const investments:InvestmentProvider={mode:'simulation',execute(asset,cents){if(cents<=0)throw Error('Positive allocation required.');return {reference:'SIM-ORDER-'+crypto.randomUUID(),status:'executed'};}};
export function requireLiveProvider(provider:{mode:string}){if(provider.mode!=='live')throw Error('Live operations are disabled. Provider onboarding and configuration required.');}
