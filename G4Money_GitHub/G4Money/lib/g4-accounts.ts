import {env} from 'cloudflare:workers';
import {countries,normalizeState,type State} from './model';
import type {EmailUser} from '../app/email-auth';
export type G4Account={account_number:number;profile_id:string;balance_cents:number;version:number;created:string};
// Legacy balance columns and entries remain immutable historical simulation data.
export async function ensureG4Account(profileId:string){
 const db=env.DB!;
 await db.prepare(`INSERT OR IGNORE INTO g4_accounts(profile_id,balance_cents,created) SELECT id,0,created FROM profiles WHERE id=?`).bind(profileId).run();
 const account=await db.prepare('SELECT * FROM g4_accounts WHERE profile_id=?').bind(profileId).first<G4Account>();
 if(!account)throw Error('Member number unavailable.');return account;
}
export async function accountState(profileId:string,state:State){const account=await ensureG4Account(profileId),clean=normalizeState(state);delete clean.g4AdjustmentCents;return {...clean,g4AccountNumber:String(account.account_number)};}
export async function g4Snapshot(user:EmailUser){const account=await ensureG4Account(user.profileId),country=countries.find(c=>c[0]===user.country)||countries[0];
 const history=await env.DB!.prepare(`SELECT e.id,e.kind,e.cents,e.symbol,e.shares_micro,e.price_cents,e.price_micros,e.price_provider,e.price_date,e.note,e.created,src.account_number source,e.destination FROM g4_entries e JOIN g4_accounts src ON src.profile_id=e.profile_id WHERE e.profile_id=? OR e.destination=? ORDER BY e.sequence DESC LIMIT 100`).bind(user.profileId,account.account_number).all();
 const holdings=await env.DB!.prepare(`SELECT symbol,SUM(CASE WHEN kind='buy' THEN shares_micro ELSE -shares_micro END) sharesMicro FROM g4_entries WHERE profile_id=? AND kind IN ('buy','sell') GROUP BY symbol HAVING sharesMicro>0`).bind(user.profileId).all();
 return {accountNumber:String(account.account_number),balanceCents:null,walletEnabled:false,historyOnly:true,memberNumberPurpose:'identity-only',version:account.version,currency:country[1],rate:country[2],history:history.results,holdings:holdings.results};
}
