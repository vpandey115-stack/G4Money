import {env} from 'cloudflare:workers';
import {requireRegistrationRegion} from '../../../../lib/registration-region';
import {input,limit,failure} from '../common';
import {emailAddress,validSessionKey} from '../../../../lib/email-security';
import {authConfig,authProvider} from '../../../../lib/email-provider';
export const dynamic='force-dynamic';
export async function POST(req:Request){try{const body=await input(req),email=emailAddress(body.email),provider=authProvider(authConfig(env));if(!validSessionKey(env.SESSION_ENCRYPTION_KEY))throw Error('Sign-in session storage needs owner configuration.');if(!['login','signup'].includes(body.mode))throw Error('Choose sign-in or create profile.');if(body.mode==='signup')requireRegistrationRegion(req,body.profile?.country);await limit(req,email,'request');await provider.requestCode(email,body.mode==='signup');return Response.json({message:'If this account can sign in, a code will arrive in its email inbox.'},{headers:{'Cache-Control':'no-store'}});}catch(e){return failure(e);}}
