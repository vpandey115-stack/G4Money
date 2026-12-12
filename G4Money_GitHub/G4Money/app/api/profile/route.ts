import {env} from 'cloudflare:workers';
import {requireUnchangedCountry} from '../../../lib/registration-region';
import {getEmailUser} from '../../email-auth';
import {input,failure} from '../auth/common';
import {profileInput} from '../../../lib/email-security';
export const dynamic='force-dynamic';
export async function POST(req:Request){try{const u=await getEmailUser();if(!u)return Response.json({error:'Sign in to edit your profile.'},{status:401});const body=await input(req),p=profileInput({...body,role:'sender'});requireUnchangedCountry(u.country,p.country);await env.DB!.prepare('UPDATE profiles SET name=?,country=? WHERE id=?').bind(p.name,p.country,u.profileId).run();return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});}catch(e){return failure(e);}}
