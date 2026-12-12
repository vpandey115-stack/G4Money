import {env} from 'cloudflare:workers';
import {getEmailUser} from '../../email-auth';
import {requireOrigin} from '../../../lib/email-security';
import {PilotError} from '../../../lib/payment-pilot';
import {createPaymentPilot} from '../../../lib/payment-pilot-store';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
async function pilot(){const user=await getEmailUser();if(!user)throw new PilotError('Sign in to open the pilot.',401);if(!env.G4_OWNER_ACCOUNT_ID||user.userId!==env.G4_OWNER_ACCOUNT_ID)throw new PilotError('The payment pilot is restricted to the founder account.',403);if(!env.DB)throw new PilotError('Pilot storage is not configured.',503);return createPaymentPilot(env.DB,user.profileId,env as unknown as Record<string,unknown>);}
export async function GET(){try{return reply(await (await pilot()).snapshot());}catch(e){return failure(e);}}
export async function POST(req:Request){try{try{requireOrigin(req);}catch{throw new PilotError('Use your G4Money workspace to submit pilot actions.',403);}const service=await pilot();if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw new PilotError('Submit JSON from the pilot workspace.',415);const reader=req.body?.getReader();if(!reader)throw new PilotError('A pilot action is required.');const chunks:Uint8Array[]=[];let size=0;while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>16000){await reader.cancel();throw new PilotError('The pilot request is too large.',413);}chunks.push(value);}const bytes=new Uint8Array(size);let position=0;for(const chunk of chunks){bytes.set(chunk,position);position+=chunk.length;}let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{throw new PilotError('Invalid pilot request.');}return reply(await service.execute(body));}catch(e){return failure(e);}}
function failure(e:unknown){return reply({error:e instanceof PilotError?e.message:'The pilot could not complete this action. Apply the latest migration and refresh.',uncertain:e instanceof PilotError&&e.uncertain},e instanceof PilotError?e.status:503);}
