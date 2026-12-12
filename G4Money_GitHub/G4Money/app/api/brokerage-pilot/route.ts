import {env} from 'cloudflare:workers';
import {getEmailUser} from '../../email-auth';
import {requireOrigin} from '../../../lib/email-security';
import {createAlpacaSandbox} from '../../../lib/alpaca-sandbox';
import {createBrokerPilot} from '../../../lib/alpaca-pilot-store';
import {PilotError} from '../../../lib/payment-pilot';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
let connection:ReturnType<typeof createAlpacaSandbox>|undefined;
function service(){return connection??=createAlpacaSandbox(env as unknown as Record<string,unknown>);}
async function authorized(){const user=await getEmailUser();if(!user)throw new PilotError('Sign in to open the brokerage pilot.',401);if(!env.G4_OWNER_ACCOUNT_ID||user.userId!==env.G4_OWNER_ACCOUNT_ID)throw new PilotError('The brokerage pilot is restricted to the founder.',403);return user;}
function failure(e:unknown){return e instanceof PilotError?reply({error:e.message},e.status):reply({error:'The brokerage pilot could not confirm this request. Refresh the saved record.'},503);}
export async function GET(){try{const u=await authorized(),store=createBrokerPilot(env.DB!,u.profileId,env as unknown as Record<string,unknown>,service());return reply({...service().status(),allocations:await store.list()});}catch(e){return failure(e);}}
export async function POST(req:Request){
 try{
  try{requireOrigin(req);}catch{throw new PilotError('Use the G4Money workspace.',403);}const u=await authorized();if(!req.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'JSON required.'},415);
  const reader=req.body?.getReader();let raw='';if(reader){const decoder=new TextDecoder();while(true){const {value,done}=await reader.read();if(done)break;raw+=decoder.decode(value,{stream:true});if(raw.length>4000){await reader.cancel();return reply({error:'Request too large.'},413);}}}
  let body;try{body=JSON.parse(raw);}catch{return reply({error:'Invalid request.'},400);}
  if(!body||!['checkConnection','createAllocation','refreshAllocation'].includes(body.action))return reply({error:'Choose a supported sandbox action.'},400);
  const allowed=body.action==='checkConnection'?['action']:body.action==='refreshAllocation'?['action','allocationId']:['action','transferId','amount','symbol','receiptConfirmed','recipientConsent','syntheticBridgeAccepted'];
  if(Object.keys(body).some(k=>!allowed.includes(k)))return reply({error:'Unexpected request fields.'},400);
  const time=Date.now(),bucket='alpaca:'+u.profileId+':'+Math.floor(time/60000),limit=await env.DB!.prepare('INSERT INTO auth_attempts(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(bucket,time+120000).first<{attempts:number}>();
  if(!limit||limit.attempts>20)return reply({error:'Too many brokerage requests. Wait a minute.'},429);
  const store=createBrokerPilot(env.DB!,u.profileId,env as unknown as Record<string,unknown>,service());
  if(body.action==='checkConnection')return reply({...service().status(),snapshot:await service().snapshot(),allocations:await store.list()});
  return reply({...service().status(),...await store.execute(body)});
 }catch(e){return failure(e);}
}
