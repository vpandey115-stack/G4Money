import {countries} from './model.ts';

const countryCodes:Record<string,string>={US:'United States',ZW:'Zimbabwe',ZA:'South Africa',GB:'United Kingdom',CA:'Canada',IN:'India',KE:'Kenya',NG:'Nigeria',BW:'Botswana',AU:'Australia',DE:'Germany'};
export function registrationRegion(req:Request){
 // Trust Workers metadata only. Client headers, locale and URL parameters are not evidence.
 const raw=(req as Request & {cf?:{country?:unknown}}).cf?.country;
 const code=typeof raw==='string'&&/^[A-Z]{2}$/.test(raw)?raw:null;
 const country=code?countryCodes[code]||null:null;
 const entry=countries.find(c=>c[0]===country);
 return {allowed:!!entry,country:entry?.[0]||null,currency:entry?.[1]||null,source:'Cloudflare IP country',message:entry?'Your registration country is detected from your connection.':code&&code!=='XX'&&code!=='T1'?'Registration is not available in your detected country.':'We could not detect your country. Retry on your usual connection.'};
}
export function requireRegistrationRegion(req:Request,claimed:unknown){
 const region=registrationRegion(req);
 if(!region.allowed)throw Error(region.message);
 if(claimed!==region.country)throw Error('Your registration country must match your detected location. Reload the signup page and try again.');
 return region.country!;
}
export function requireUnchangedCountry(current:string,requested:string){
 if(current!==requested)throw Error('Your registered country cannot be changed here. Contact support for a country review.');
}
