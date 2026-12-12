import {env} from 'cloudflare:workers';
import {getEmailUser} from '../../../email-auth';
import {validSessionKey} from '../../../../lib/email-security';
import {authConfig} from '../../../../lib/email-provider';
export const dynamic='force-dynamic';
export async function GET(){let configured=false;try{authConfig(env);configured=!!env.DB&&validSessionKey(env.SESSION_ENCRYPTION_KEY);}catch{}const user=await getEmailUser();return Response.json({configured,user:user?{name:user.displayName,email:user.email,role:user.role,country:user.country}:null},{headers:{'Cache-Control':'private, no-store'}});}
