import {env} from 'cloudflare:workers';
import {headers} from 'next/headers';
import {authConfig,authProvider} from '../lib/email-provider';
import {cookieSession,decryptToken,sha256} from '../lib/email-security';
export type EmailUser={userId:string;profileId:string;email:string;displayName:string;fullName:string;role:'member';country:string};
export async function getEmailUser():Promise<EmailUser|null>{
 const h=await headers(),session=cookieSession(h.get('Cookie'));if(!session||!env.DB)return null;
 try{const row=await env.DB.prepare('SELECT p.*,s.token_cipher FROM app_sessions s JOIN profiles p ON p.id=s.user_id WHERE s.id_hash=? AND s.expires_at>?').bind(await sha256(session),Date.now()).first<any>();if(!row)return null;const token=await decryptToken(row.token_cipher,env.SESSION_ENCRYPTION_KEY||''),verified=await authProvider(authConfig(env)).getUser(token);if(verified.id!==row.id||verified.email!==row.email)return null;return {profileId:row.id,userId:row.id,email:verified.email,displayName:row.name,fullName:row.name,role:'member',country:row.country};}catch{return null;}
}
