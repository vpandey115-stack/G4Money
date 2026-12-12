import {env} from 'cloudflare:workers';
import {accountState} from '../../../lib/g4-accounts';
import {linkedAccount} from '../../../lib/accounts';
import {getEmailUser} from '../../email-auth';
import {initial,normalizeState,applyRequest,type State} from '../../../lib/model';
export const dynamic='force-dynamic';
class HttpError extends Error{status:number;constructor(message:string,status:number){super(message);this.status=status;}}
async function identity(){const user=await getEmailUser();if(!user)throw new HttpError('Your session expired. Sign in to G4 Money again.',401);if(!env.DB)throw new HttpError('Saved records are temporarily unavailable. Please retry.',503);return user.profileId;}
async function read(owner:string){await env.DB!.prepare('INSERT OR IGNORE INTO workspaces(owner,data,revision) VALUES(?,?,0)').bind(owner,JSON.stringify(initial())).run();const row=await env.DB!.prepare('SELECT data,revision FROM workspaces WHERE owner=?').bind(owner).first<{data:string;revision:number}>();if(!row)throw new HttpError('Workspace could not be loaded. Please retry.',503);return row;}
function response(state:State,revision:number){const {requests:_requests,...visibleState}=state;return Response.json({state:visibleState,revision},{headers:{'Cache-Control':'private, no-store'}});}
function failure(e:unknown){if(e instanceof HttpError)return Response.json({error:e.message},{status:e.status});if(e instanceof Error&&e.message.includes('CHECK constraint'))return Response.json({error:'Not enough available G4 Money funds. Refresh and review your action.'},{status:400});console.error('Workspace storage error',e instanceof Error?e.message:'Unknown');return Response.json({error:'Could not save your workspace. Retry the same action safely.'},{status:503});}
export async function GET(){try{const owner=await identity(),row=await read(owner);return response(await accountState(owner,JSON.parse(row.data)),row.revision);}catch(e){return failure(e);}}
export async function POST(req:Request){
 try{
  const origin=req.headers.get('Origin');if(origin&&origin!==new URL(req.url).origin)throw new HttpError('This action must come from the G4 workspace.',403);
  if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw new HttpError('Use a JSON action.',415);
  const owner=await identity();const raw=await req.text();if(raw.length>12000)throw new HttpError('Action is too large.',413);
  let body;try{body=JSON.parse(raw);}catch{throw new HttpError('Invalid action data.',400);}
  if(!body||typeof body!=='object'||!body.action||typeof body.requestKey!=='string')throw new HttpError('Missing action reference.',400);
  if(['flag','reviewCase','reconcile','verifyRecipient'].includes(body.action.type)&&owner!==env.G4_OWNER_ACCOUNT_ID)throw new HttpError('Founder admin access is required.',403);
  for(let i=0;i<5;i++){
   const row=await read(owner);const before=normalizeState(JSON.parse(row.data));if(body.action.type==='consent'){const transfer=JSON.parse(row.data).transfers.find((t:any)=>t.id===body.action.id);if(transfer&&await linkedAccount(owner,transfer.recipient))throw new HttpError('This allocation must be reviewed by the linked recipient account.',403);}
   let state;try{state=applyRequest(before,body.action,body.requestKey,owner);delete state.g4AdjustmentCents;delete state.g4AccountNumber;}catch(e){throw new HttpError((e as Error).message,400);}
   const consentRecipient=body.action.type==='consent'?state.transfers.find((t:any)=>t.id===body.action.id)?.recipient:null;
   const update=consentRecipient?env.DB!.prepare('UPDATE workspaces SET data=?,revision=revision+1 WHERE owner=? AND revision=? AND NOT EXISTS (SELECT 1 FROM recipient_accounts WHERE owner=? AND recipient=? AND status=?)').bind(JSON.stringify(state),owner,row.revision,owner,consentRecipient,'active'):env.DB!.prepare('UPDATE workspaces SET data=?,revision=revision+1 WHERE owner=? AND revision=?').bind(JSON.stringify(state),owner,row.revision);
   const result=await update.run();
   if(result.meta.changes===1)return response(await accountState(owner,state),row.revision+1);
  }
  throw new HttpError('Another action updated your workspace. Retry this action safely.',409);
 }catch(e){return failure(e);}
}
