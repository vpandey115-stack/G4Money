import {env} from 'cloudflare:workers';
import {getEmailUser} from '../../email-auth';
import {g4Snapshot} from '../../../lib/g4-accounts';
import {requireOrigin} from '../../../lib/email-security';
import {portfolio,type Trade} from '../../../lib/g4-portfolio';
import {WALLET_DISABLED} from '../../../lib/product-policy';
export const dynamic='force-dynamic';
const response=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(){try{const user=await getEmailUser();if(!user)return response({error:'Sign in to G4Money.'},401);const data=await g4Snapshot(user),trades=await env.DB!.prepare("SELECT kind,symbol,shares_micro,cents,cost_basis_cents FROM g4_entries WHERE profile_id=? AND kind IN ('buy','sell') ORDER BY sequence").bind(user.profileId).all<Trade>();return response({...data,portfolio:portfolio(trades.results)});}catch{return response({error:'Could not load your member details. Retry.'},503);}}
// Retirement applies to all callers, including old tabs and saved request references.
export async function POST(req:Request){try{requireOrigin(req);}catch{return response({error:'Use the G4Money app.'},403);}const user=await getEmailUser();if(!user)return response({error:'Sign in to G4Money.'},401);return response({error:WALLET_DISABLED,code:'WALLET_DISABLED'},403);}
