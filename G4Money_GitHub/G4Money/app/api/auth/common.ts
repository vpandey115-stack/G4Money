import {env} from 'cloudflare:workers';
import {requireOrigin,sha256} from '../../../lib/email-security';
export async function input(req:Request){requireOrigin(req);if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw Error('Submit JSON from the login form.');const raw=await req.text();if(raw.length>3000)throw Error('Sign-in request is too large.');return JSON.parse(raw);}
export async function limit(req:Request,email:string,kind:'request'|'verify'){
 if(!env.DB)throw Error('Account storage is not configured.');const now=Date.now();const limits=kind==='request'?[[email,60000,1],['ip:'+(req.headers.get('CF-Connecting-IP')||'local'),600000,20]] as const:[[email,600000,8],['ip:'+(req.headers.get('CF-Connecting-IP')||'local'),600000,40]] as const;
 for(const [value,period,max] of limits){const bucket=kind+':'+await sha256(value)+':'+Math.floor(now/period);const result=await env.DB.prepare('INSERT INTO auth_attempts(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(bucket,now+period).first<{attempts:number}>();if(!result||result.attempts>max)throw Error('Too many attempts. Please wait before trying again.');}
 await env.DB.prepare('DELETE FROM auth_attempts WHERE expires_at<?').bind(now-86400000).run();
}
export function failure(e:unknown){return Response.json({error:e instanceof Error?e.message:'Sign-in could not be completed.'},{status:400,headers:{'Cache-Control':'no-store'}});}
