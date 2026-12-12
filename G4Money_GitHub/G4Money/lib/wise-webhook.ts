import {PilotError,pilotId,pilotUuid} from './payment-pilot.ts';
/** Wise's published sandbox RSA key. Production signatures are deliberately unsupported. */
export const wiseSandboxWebhookKey=`-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwpb91cEYuyJNQepZAVfP
ZIlPZfNUefH+n6w9SW3fykqKu938cR7WadQv87oF2VuT+fDt7kqeRziTmPSUhqPU
ys/V2Q1rlfJuXbE+Gga37t7zwd0egQ+KyOEHQOpcTwKmtZ81ieGHynAQzsn1We3j
wt760MsCPJ7GMT141ByQM+yW1Bx+4SG3IGjXWyqOWrcXsxAvIXkpUD/jK/L958Cg
nZEgz0BSEh0QxYLITnW1lLokSx/dTianWPFEhMC9BgijempgNXHNfcVirg1lPSyg
z7KqoKUN0oHqWLr2U1A+7kqrl6O2nx3CKs1bj1hToT1+p4kcMoHXA7kA+VBLUpEs
VwIDAQAB
-----END PUBLIC KEY-----`;
function bytes64(value:string){try{return Uint8Array.from(atob(value),c=>c.charCodeAt(0));}catch{throw new PilotError('Invalid webhook signature.',401);}}
export async function verifyWiseSignature(raw:Uint8Array,signature:string|null,keyPem=wiseSandboxWebhookKey){
  if(!signature||signature.length>1024||!/^[A-Za-z0-9+/]+=*$/.test(signature))throw new PilotError('Missing or invalid webhook signature.',401);
  const der=bytes64(keyPem.replace(/-----[^-]+-----/g,'').replace(/\s/g,''));
  const key=await crypto.subtle.importKey('spki',der.buffer,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  const sig=bytes64(signature);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,sig.buffer,raw.slice().buffer))throw new PilotError('Webhook signature verification failed.',401);
}
export type WiseEvent={providerId:number;profileId:number;state:string;occurredAt:number};
export function wiseTestSubscription(raw:Uint8Array){let value:any;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw new PilotError('Invalid webhook JSON.');}return pilotUuid(value?.subscription_id);}
export async function signedBodyHash(raw:Uint8Array){const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',raw.slice().buffer));return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');}
export function wiseEvent(raw:Uint8Array,subscription:string,profile:number,test=false,now=Date.now()):WiseEvent|null {
  let value:any;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw new PilotError('Invalid webhook JSON.');}
  if(value?.subscription_id!==pilotUuid(subscription))throw new PilotError('This webhook subscription is not configured.',403);
  if(test)return null;
  if(value.schema_version!=='4.0.0'||value.event_type!=='transfers#state-change')throw new PilotError('Subscribe to version 4.0.0 transfer state events only.',422);
  const resource=value.data?.resource,state=value.data?.current_state,occurred=value.data?.occurred_at;
  if(resource?.type!=='transfer'||resource.profile_id!==profile)throw new PilotError('This event belongs to a different sandbox profile.',403);
  const occurredAt=typeof occurred==='string'&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(occurred)?Date.parse(occurred):NaN;
  if(!Number.isFinite(occurredAt)||occurredAt>now+300000||typeof state!=='string'||!/^[a-z_]{1,60}$/.test(state))throw new PilotError('Incomplete provider event.');
  return {providerId:pilotId(resource.id),profileId:profile,state,occurredAt};
}
