import {env} from 'cloudflare:workers';
import {getEmailUser} from '../../email-auth';
import {g4Snapshot} from '../../../lib/g4-accounts';
import {recipientSnapshot,applyRecipientRequest} from '../../../lib/recipient-portal';
import {requireOrigin} from '../../../lib/email-security';
import type {RecipientAccount} from '../../../lib/accounts';
export const dynamic='force-dynamic';
type Member=NonNullable<Awaited<ReturnType<typeof getEmailUser>>>;
async function view(user:Member){
 const account=await g4Snapshot(user),links=await env.DB!.prepare("SELECT a.*,w.data FROM recipient_accounts a JOIN workspaces w ON w.owner=a.owner WHERE a.email=? AND a.status='active' ORDER BY a.created,a.id").bind(user.email).all<RecipientAccount&{data:string}>();
 const sources=links.results.map(link=>({link,snapshot:recipientSnapshot(JSON.parse(link.data),link.recipient)})),transfers=sources.flatMap(({link,snapshot})=>snapshot.transfers.map(t=>({...t,destination:snapshot.recipient,verification:snapshot.verification,linkId:link.id}))).sort((a,b)=>b.created.localeCompare(a.created));
 return {recipient:{id:user.profileId,name:user.displayName,country:user.country,method:'External payout destination',eligible:false},transfers,linked:links.results.length>0,verification:null,currency:account.currency,rate:account.rate,walletEnabled:false,historyOnly:true,cashCents:sources.reduce((n,s)=>n+s.snapshot.cashCents,0),cashReceivedCents:sources.reduce((n,s)=>n+s.snapshot.cashCents,0),investedCents:sources.reduce((n,s)=>n+s.snapshot.investedCents,0),pendingCents:sources.reduce((n,s)=>n+s.snapshot.pendingCents,0),coinsIssued:sources.reduce((n,s)=>n+s.snapshot.coinsIssued,0),g4AccountNumber:account.accountNumber,revision:Date.now()};
}
export async function GET(){try{const user=await getEmailUser();if(!user)return Response.json({error:'Sign in to your G4 Money account.'},{status:401});return Response.json(await view(user),{headers:{'Cache-Control':'private, no-store'}});}catch{return Response.json({error:'Could not load your incoming transfers. Please retry.'},{status:503});}}
export async function POST(req:Request){try{
 try{requireOrigin(req);}catch{return Response.json({error:'Use the G4 Money app to review this allocation.'},{status:403});}
 const user=await getEmailUser();if(!user)return Response.json({error:'Sign in to your G4 Money account.'},{status:401});
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))return Response.json({error:'JSON required.'},{status:415});const raw=await req.text();if(raw.length>3000)return Response.json({error:'Action too large.'},{status:413});let body:any;try{body=JSON.parse(raw);}catch{return Response.json({error:'Invalid action.'},{status:400});}
 if(typeof body?.requestKey!=='string'||typeof body?.action?.id!=='string'||body.action.type!=='consent')return Response.json({error:'A consent decision and action reference are required.'},{status:400});
 const link=await env.DB!.prepare("SELECT a.* FROM recipient_accounts a JOIN workspaces w ON w.owner=a.owner WHERE a.email=? AND a.status='active' AND EXISTS(SELECT 1 FROM json_each(w.data,'$.transfers') t WHERE json_extract(t.value,'$.id')=? AND json_extract(t.value,'$.recipient')=a.recipient)").bind(user.email,body.action.id).first<RecipientAccount>();if(!link)return Response.json({error:'This allocation is not linked to your account.'},{status:403});
 for(let i=0;i<5;i++){
  const row=await env.DB!.prepare('SELECT data,revision FROM workspaces WHERE owner=?').bind(link.owner).first<{data:string;revision:number}>();if(!row)throw Error('Workspace unavailable');let state;try{state=applyRecipientRequest(JSON.parse(row.data),body.action,body.requestKey,link.recipient,user.profileId);}catch(e){return Response.json({error:(e as Error).message},{status:400});}
  const update=env.DB!.prepare("UPDATE workspaces SET data=?,revision=revision+1 WHERE owner=? AND revision=? AND EXISTS(SELECT 1 FROM recipient_accounts WHERE id=? AND email=? AND status='active')").bind(JSON.stringify(state),link.owner,row.revision,link.id,user.email),result=await update.run();if(result.meta.changes===1)return Response.json(await view(user),{headers:{'Cache-Control':'private, no-store'}});
 }
 return Response.json({error:'Your account changed. Retry the same decision.'},{status:409});
 }catch{return Response.json({error:'Could not confirm your decision. Retry the same action safely.'},{status:503});}}
