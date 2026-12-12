import {env} from 'cloudflare:workers';
import {PilotError,pilotUuid,pilotId} from '../../../../lib/payment-pilot';
import {verifyWiseSignature,wiseEvent,wiseTestSubscription,signedBodyHash} from '../../../../lib/wise-webhook';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
  try{
    if(!env.DB||!env.WISE_SANDBOX_PROFILE_ID)throw new PilotError('Sandbox webhook configuration is incomplete.',503);
    let profile:number;try{profile=pilotId(env.WISE_SANDBOX_PROFILE_ID);}catch{throw new PilotError('Sandbox webhook configuration is invalid.',503);}
    if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw new PilotError('JSON is required.',415);
    const reader=req.body?.getReader();if(!reader)throw new PilotError('Missing event.');
    const chunks:Uint8Array[]=[];let size=0;
    while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>16384){await reader.cancel();throw new PilotError('Event is too large.',413);}chunks.push(part.value);}
    const raw=new Uint8Array(size);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length;}
    await verifyWiseSignature(raw,req.headers.get('X-Signature-SHA256'));
    // Wise sends a test during subscription creation, before its UUID can be configured.
    // A signed test may be acknowledged; it can never store or alter a transfer.
    if(req.headers.get('X-Test-Notification')==='true'){wiseTestSubscription(raw);return reply({accepted:true,test:true});}
    let subscription:string;try{subscription=pilotUuid(env.WISE_SANDBOX_WEBHOOK_SUBSCRIPTION_ID);}catch{throw new PilotError('Configure the resulting sandbox subscription ID before accepting events.',503);}
    const event=wiseEvent(raw,subscription,profile)!;
    const delivery=pilotUuid(req.headers.get('X-Delivery-Id'));
    // Deduplicate the signed body, because delivery headers are not covered by its signature.
    const hash=await signedBodyHash(raw);
    const result=await env.DB.prepare('INSERT OR IGNORE INTO g4_pilot_events(event_hash,delivery_id,provider_id,provider_profile_id,state,occurred_at,received_at) VALUES(?,?,?,?,?,?,?)').bind(hash,delivery,event.providerId,event.profileId,event.state,event.occurredAt,Date.now()).run();
    // Inbox observations never debit accounts or replace an API-confirmed transfer state.
    return reply({accepted:true,duplicate:result.meta.changes===0});
  }catch(error){return reply({error:error instanceof PilotError?error.message:'The webhook could not be stored.'},error instanceof PilotError?error.status:503);}
}
