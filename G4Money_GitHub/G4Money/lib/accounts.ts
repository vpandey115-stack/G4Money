import {env} from 'cloudflare:workers';
export type RecipientAccount={id:string;email:string;owner:string;recipient:string;status:string;created:string};
export async function recipientAccount(email:string){if(!env.DB)return null;return env.DB.prepare('SELECT id,email,owner,recipient,status,created FROM recipient_accounts WHERE email=? AND status=?').bind(email.toLowerCase(),'active').first<RecipientAccount>();}
export async function linkedAccount(owner:string,recipient:string){if(!env.DB)return null;return env.DB.prepare('SELECT id,email,owner,recipient,status,created FROM recipient_accounts WHERE owner=? AND recipient=? AND status=?').bind(owner,recipient,'active').first<RecipientAccount>();}
