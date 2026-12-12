import {getEmailUser} from '../../email-auth';
import {exchangeRates} from '../../../lib/fx-provider';
export const dynamic='force-dynamic';
export async function GET(){const headers={'Cache-Control':'private, no-store'};try{if(!await getEmailUser())return Response.json({error:'Sign in to view exchange rates.'},{status:401,headers});return Response.json(await exchangeRates(),{headers});}catch{return Response.json({error:'Exchange rates are temporarily unavailable. Please retry.'},{status:503,headers});}}
