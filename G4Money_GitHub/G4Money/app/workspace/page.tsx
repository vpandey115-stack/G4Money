import {env} from 'cloudflare:workers';
import {getEmailUser} from '../email-auth';
import {redirect} from 'next/navigation';
import Workspace from '../workspace';
export const dynamic='force-dynamic';
export default async function Page(){const user=await getEmailUser();if(!user)redirect('/login');const profile={name:user.displayName,email:user.email,country:user.country,role:user.role};return <Workspace name={user.displayName} isAdmin={user.profileId===env.G4_OWNER_ACCOUNT_ID} profile={profile}/>;}
