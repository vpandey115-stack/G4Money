import {env} from 'cloudflare:workers';
import {accountState} from '../../../lib/g4-accounts';
import {getEmailUser} from '../../email-auth';
import {applyRequest,normalizeState,initial,type State} from '../../../lib/model';
import {emailAddress,requireOrigin} from '../../../lib/email-security';
export const dynamic='force-dynamic';
class RequestError extends Error{constructor(message:string,public status=400){super(message);}}
async function visible(owner:string,state:State,revision:number,recipient:string,linkStatus:string){const {requests:_requests,...data}=await accountState(owner,state);return Response.json({state:data,revision,recipient,linkStatus},{headers:{'Cache-Control':'private, no-store'}});}
export async function POST(req:Request){
 try{
  try{requireOrigin(req);}catch(e){throw new RequestError((e as Error).message,403);}
  const user=await getEmailUser();if(!user)throw new RequestError('Sign in to G4 Money again.',401);if(!env.DB)throw new RequestError('Account storage is unavailable.',403);
  if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw new RequestError('JSON required.',415);
  const raw=await req.text();if(raw.length>4000)throw new RequestError('Recipient details are too large.',413);
  let body:any;try{body=JSON.parse(raw);}catch{throw new RequestError('Invalid recipient details.');}
  if(!body?.action||!['recipient','recipientDetails'].includes(body.action.type)||typeof body.requestKey!=='string')throw new RequestError('A recipient action reference is required.');
  body.requestKey=body.requestKey.trim();
  const input=body.action;let email='';try{email=input.email===undefined||input.email===''?'':emailAddress(input.email);}catch(e){throw new RequestError((e as Error).message);}
  for(const field of ['bankName','accountLast4'])if(input[field]!==undefined&&typeof input[field]!=='string')throw new RequestError('Bank name and last four digits must be text.');
  if(email&&(email===user.email||email===env.G4_OWNER_EMAIL?.toLowerCase()))throw new RequestError('Use the recipient’s own email, different from the sender’s.');
  const action=input.type==='recipient'?{type:'recipient',name:input.name,country:input.country,method:input.method,bankName:input.bankName||'',accountLast4:input.accountLast4||'',email}:{type:'recipientDetails',recipient:input.recipient,bankName:input.bankName||'',accountLast4:input.accountLast4||'',email};
  await env.DB.prepare('INSERT OR IGNORE INTO workspaces(owner,data,revision) VALUES(?,?,0)').bind(user.userId,JSON.stringify(initial())).run();
  for(let attempt=0;attempt<5;attempt++){
   const row=await env.DB.prepare('SELECT data,revision FROM workspaces WHERE owner=?').bind(user.userId).first<{data:string;revision:number}>();if(!row)throw Error('Workspace unavailable');
   const before:State=JSON.parse(row.data);let state:State;
   try{state=applyRequest(before,action,body.requestKey,user.profileId);}catch(e){throw new RequestError((e as Error).message);}
   const recipient=action.type==='recipientDetails'?state.recipients.find(r=>r.id===action.recipient):state.recipients.find(r=>r.name.toLowerCase()===String(action.name).trim().toLowerCase()&&r.country===action.country&&r.method===action.method);
   if(!recipient)throw new RequestError('Recipient was not found.');
   // A retry must never restore a link that was subsequently revoked.
   if(before.requests?.some(r=>r.key===body.requestKey)){const link=await env.DB.prepare('SELECT status FROM recipient_accounts WHERE owner=? AND recipient=?').bind(user.userId,recipient.id).first<{status:string}>();return visible(user.profileId,state,row.revision,recipient.id,link?.status||'unlinked');}
   let previous:any=null;
   if(email){
    const linked=await env.DB.prepare('SELECT id,owner,recipient,email,created FROM recipient_accounts WHERE owner=? AND (email=? OR recipient=?)').bind(user.profileId,email,recipient.id).all<any>();
    if(linked.results.some(a=>a.owner!==user.userId||a.recipient!==recipient.id||a.email!==email))throw new RequestError('This email or destination already has a different account link. Use Recipient accounts to review it.',409);
    previous=linked.results[0];
   }
   const data=JSON.stringify(state),nextRevision=row.revision+1;
   const update=env.DB.prepare('UPDATE workspaces SET data=?,revision=revision+1 WHERE owner=? AND revision=?').bind(data,user.profileId,row.revision);
   if(!email){const result=await update.run();if(result.meta.changes===1)return visible(user.profileId,state,nextRevision,recipient.id,'unchanged');continue;}
   const link=env.DB.prepare('INSERT INTO recipient_accounts(id,email,owner,recipient,status,created) SELECT ?,?,?,?,?,? FROM workspaces WHERE owner=? AND revision=? AND data=? ON CONFLICT(id) DO UPDATE SET status=excluded.status').bind(previous?.id||crypto.randomUUID(),email,user.userId,recipient.id,'active',previous?.created||new Date().toISOString(),user.userId,nextRevision,data);
   // The exact committed data guards the link write when a concurrent CAS fails.
   // D1 rolls back the whole batch if a uniqueness constraint rejects the link.
   const results=await env.DB.batch([update,link]);
   if(results[0].meta.changes===1&&results[1].meta.changes===1)return visible(user.profileId,state,nextRevision,recipient.id,'active');
  }
  throw new RequestError('Your workspace changed. Retry the same save safely.',409);
 }catch(e){if(e instanceof RequestError)return Response.json({error:e.message},{status:e.status});if((e as Error).message?.includes('UNIQUE constraint'))return Response.json({error:'This email or recipient was linked by another save. Reload before trying again.'},{status:409});return Response.json({error:'The recipient save could not be confirmed. Retry the same details safely.'},{status:503});}
}
