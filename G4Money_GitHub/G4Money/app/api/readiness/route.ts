import {env} from 'cloudflare:workers';
import {getEmailUser} from '../../email-auth';
import {bankSandboxReadiness} from '../../../lib/banking-sandbox';
import {sandboxReadiness} from '../../../lib/readiness';
import {alpacaStatus} from '../../../lib/alpaca-sandbox';
export const dynamic='force-dynamic';
export async function GET(){const user=await getEmailUser();if(!user||user.userId!==env.G4_OWNER_ACCOUNT_ID)return Response.json({error:'Founder admin access is required.'},{status:403});const values=env as unknown as Record<string,unknown>,broker=alpacaStatus(values);return Response.json({providers:[...sandboxReadiness(values).filter(p=>p.kind!=='BROKER'),{kind:'BROKER · Alpaca',urlPresent:true,urlValid:true,keyPresent:broker.configured,status:broker.configured?'Settings present — check access in Alpaca sandbox pilot':'Awaiting Alpaca client ID, client secret and test account ID',connected:false,mode:'Sandbox account monitoring and consented remittance test orders; live execution disabled'},bankSandboxReadiness(values)]},{headers:{'Cache-Control':'private, no-store'}});}
