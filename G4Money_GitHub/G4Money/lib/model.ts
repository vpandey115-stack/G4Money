import { reconciliation, type Verification, type ReviewCase, type AuditEvent } from './phase.ts';
import { payments, investments } from './providers.ts';
import {assertWorkspaceActionAllowed} from './product-policy.ts';
import {proposedPricing,type PricingSnapshot} from './pricing.ts';
export const countries = [['United States','USD',1],['Zimbabwe','ZWG',26],['South Africa','ZAR',18],['United Kingdom','GBP',.79],['Canada','CAD',1.36],['India','INR',83],['Kenya','KES',130],['Nigeria','NGN',1500],['Botswana','BWP',13.5],['Australia','AUD',1.52],['Germany','EUR',.92]] as const;
export const assets = {'US stocks':['AAPL','MSFT','NVDA','AMZN','GOOGL','KO','WMT','PEP','HD','PG','PPG']};
export type Role='sender'|'recipient';
export type Recipient={id:string;name:string;country:string;method:string;eligible:boolean;bank?:{name:string;last4:string}};
export type Transfer={pricing?:PricingSnapshot;id:string;key:string;created:string;recipient:string;amount:number;currency:string;rate:number;usd:number;fee:number;total:number;cash:number;investment:number;percent:number;asset:string;category:string;company:string;companyCountry?:string;purpose:string;status:string;investmentStatus:string;coins:number;rewardPolicy?:'retired';consent:string;settledAt?:string;approvedAt?:string;paymentReference?:string;orderReference?:string;reviewStatus?:string;consentEvidence?:{recipient:string;decision:string;terms:string;created:string;mode:string};originalInvestment?:number;refunded?:number};
export type State={g4AccountNumber?:string;g4AdjustmentCents?:number;demoAccount?:{openingCents:number;topUps:{id:string;cents:number;created:string}[]};verifications?:Verification[];cases?:ReviewCase[];audit?:AuditEvent[];checks?:ReturnType<typeof reconciliation>[];positions:{id:string;role:Role;asset:string;amount:number;created:string;reference?:string}[];recipients:Recipient[];transfers:Transfer[];redemptions:{id:string;role:Role;coins:number;created:string}[];referrals:{id:string;name:string;transferId:string;reward:number}[];cash:{sender:number;recipient:number};requests?:{key:string;signature:string}[];};
export const initial=():State=>({demoAccount:{openingCents:0,topUps:[]},positions:[],recipients:[{id:'r1',name:'Tariro Moyo',country:'Zimbabwe',method:'Mobile wallet',eligible:false},{id:'r2',name:'Aarav Patel',country:'India',method:'Bank account',eligible:false}],transfers:[],redemptions:[],referrals:[],cash:{sender:0,recipient:0},requests:[]});
export function normalizeState(s:State):State{return {...s,demoAccount:s.demoAccount||legacyDemoAccount(s),verifications:s.verifications||[],cases:s.cases||[],audit:s.audit||[],checks:s.checks||[],positions:s.positions||[],requests:s.requests||[]};}
function legacyDemoAccount(s:State){return {openingCents:Math.max(1000000,s.transfers.reduce((n,t)=>n+t.total-(t.refunded||0),0)),topUps:[]};}
export function demoFunds(s:State){const account=s.demoAccount||legacyDemoAccount(s),funded=account.openingCents+account.topUps.reduce((n,t)=>n+t.cents,0),reserved=s.transfers.filter(t=>t.status==='Awaiting settlement').reduce((n,t)=>n+t.total,0),spent=s.transfers.filter(t=>t.status==='Delivered (simulation)').reduce((n,t)=>n+t.total,0);return {available:(s.g4AdjustmentCents||0)+funded-s.transfers.reduce((n,t)=>n+t.total-(t.refunded||0),0),reserved,spent,funded};}
function bankDetails(a:any,method:string){
 const name=a.bankName===undefined?'':typeof a.bankName==='string'?a.bankName.trim():null,last4=a.accountLast4===undefined?'':typeof a.accountLast4==='string'?a.accountLast4.trim():null;
 if(name===null||last4===null||name.length>80||(last4&&!/^\d{4}$/.test(last4)))throw Error('Use a bank name of up to 80 characters and only the last four account digits.');
 if(method!=='Bank account'&&(name||last4))throw Error('Bank details apply only to bank destinations.');
 return name||last4?{name,last4}:undefined;
}
function text(v:unknown,max:number,label:string){if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw Error(`Enter a valid ${label}.`);return v.trim();}
export function cents(value:number){if(!Number.isFinite(value)||Math.abs(value*100-Math.round(value*100))>0.00001)throw Error('Use an amount with no more than two decimal places.');return Math.round(value*100);}
export function quote(amount:number,currency:string,percent:number,targetCurrency=currency){
 const c=countries.find(x=>x[1]===currency);
 if(!c||typeof amount!=='number'||!Number.isFinite(amount)||amount<1||amount>1000000||![0,2,5,10].includes(percent))throw Error('Enter an amount from 1 to 1,000,000 and select a valid allocation.');
 const source=cents(amount),usd=Math.round(source/c[2]);
 if(usd<100)throw Error('Minimum transfer is USD 1 equivalent.');
 const target=countries.find(x=>x[1]===targetCurrency);if(!target)throw Error('Select a supported destination currency.');
 const investment=Math.round(usd*percent/100);
 return {amount:source,currency,rate:c[2],usd,investment,...proposedPricing(usd,investment,currency,targetCurrency,target[2])};
}
export function balances(s:State,role:string){if(!['sender','recipient'].includes(role))throw Error('Invalid wallet.');return s.transfers.reduce((n,t)=>n+t.coins,0)+(role==='sender'?s.referrals.reduce((n,r)=>n+r.reward,0):0)-s.redemptions.filter(r=>r.role===role).reduce((n,r)=>n+r.coins,0);}
export function signature(value:unknown):string{if(Array.isArray(value))return '['+value.map(signature).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+signature((value as Record<string,unknown>)[k])).join(',')+'}';return JSON.stringify(value);}
export function mutate(s:State,a:any):State {
 assertWorkspaceActionAllowed(a);
 if(!a||typeof a!=='object'||Array.isArray(a)||typeof a.type!=='string')throw Error('Invalid action.');
 if(a.type==='recipient'){
  const name=text(a.name,80,'recipient name');if(!countries.some(c=>c[0]===a.country)||!['Bank account','Mobile wallet'].includes(a.method))throw Error('Select recipient country and delivery method.');
  if(s.recipients.some(r=>r.name.toLowerCase()===name.toLowerCase()&&r.country===a.country&&r.method===a.method))throw Error('This recipient is already saved.');
  const bank=bankDetails(a,a.method);s.recipients.push({id:crypto.randomUUID(),name,country:a.country,method:a.method,eligible:false,...(bank?{bank}:{})});
 }else if(a.type==='recipientDetails'){
  const r=s.recipients.find(r=>r.id===a.recipient);if(!r)throw Error('Select a saved recipient.');const bank=bankDetails(a,r.method);if(bank)r.bank=bank;else delete r.bank;
 }else if(a.type==='transfer'){
  const key=text(a.key,100,'request reference'),r=s.recipients.find(r=>r.id===a.recipient);if(!r)throw Error('Select a saved recipient.');
  const q=quote(a.amount,a.currency,a.percent,countries.find(c=>c[0]===r.country)![1]),category=a.percent===0?'':a.category,asset=a.percent===0?'':a.asset;
  if(a.percent!==0&&(!Object.hasOwn(assets,category)||!(assets as Record<string,string[]>)[category].includes(asset)))throw Error('Select a supported investment.');
  if(a.company!==undefined&&typeof a.company!=='string')throw Error('Invalid company.');const company=a.company?.trim()||'';
  if(company.length>100)throw Error('Company name is too long.');
  const purpose=a.purpose||'Family support';if(!['Family support','Staff','Contractor','Supplier'].includes(purpose))throw Error('Invalid payout purpose.');
  if(purpose!=='Family support'&&!company)throw Error('Company name is required for business payouts.');
  const companyCountry=company?(a.companyCountry||'United States'):'';if(company&&!countries.some(c=>c[0]===companyCountry))throw Error('Choose a supported company country.');
  const existing=s.transfers.find(t=>t.key===key);if(existing){if(existing.recipient!==r.id||existing.amount!==q.amount||existing.currency!==q.currency||existing.percent!==a.percent||existing.asset!==asset||existing.category!==category||existing.company!==company||existing.purpose!==purpose||(existing.companyCountry||(existing.company?'United States':''))!==companyCountry)throw Error('This request reference belongs to a different transfer. Start a new review.');return s;}
  // Records-only remittance rehearsal: no G4Money balance is reserved or debited.
  s.transfers.unshift({...q,id:'G4-'+crypto.randomUUID().toUpperCase(),key,created:new Date().toISOString(),recipient:r.id,percent:a.percent,asset,category,company,companyCountry,purpose,status:'Awaiting settlement',investmentStatus:q.investment?'Awaiting recipient consent':'No allocation',coins:0,consent:q.investment?'Pending':'Not required',originalInvestment:q.investment,refunded:0,rewardPolicy:'retired'});
 }else if(['settle','fail','consent'].includes(a.type)){
  const t=s.transfers.find(t=>t.id===a.id);if(!t)throw Error('Transfer not found.');
  if(a.type==='settle'){
   if(t.status!=='Awaiting settlement')throw Error('Transfer already processed.');if(t.reviewStatus==='Held')throw Error('An admin review must clear this payment first.');
   const result=payments.settle(t.id);t.status='Delivered (simulation)';t.coins=0;t.settledAt=new Date().toISOString();t.paymentReference=result.reference;
  }else if(a.type==='fail'){
   if(t.status!=='Awaiting settlement')throw Error('Only pending transfers can fail.');t.status='Failed — sender refunded (simulation)';t.investmentStatus='Cancelled';t.coins=0;t.refunded=t.total;t.consent='Cancelled';
  }else{
   if(t.status!=='Delivered (simulation)'||t.investmentStatus!=='Awaiting recipient consent')throw Error('Only delivered, pending allocations can be reviewed.');
   if(!['approve','decline'].includes(a.decision))throw Error('Choose approve or decline.');
   if(a.decision==='approve'&&t.reviewStatus==='Held')throw Error('An admin review must clear this allocation first.');
   if(a.decision==='approve'&&s.verifications?.find(v=>v.recipient===t.recipient)?.investment==='Ineligible')throw Error('This test recipient is marked ineligible. Review onboarding before approval.');
   if(a.decision==='approve'&&a.eligible!==true)throw Error('Confirm test account eligibility before approving.');
   if(a.decision==='approve'){if(!Object.hasOwn(assets,t.category)||!(assets as Record<string,string[]>)[t.category].includes(t.asset))throw Error('This historical allocation is outside the current remittance stock investment scope. Keep it as simulated cash instead.');const result=investments.execute(t.asset,t.investment);t.orderReference=result.reference;s.recipients.find(r=>r.id===t.recipient)!.eligible=true;}
   t.consentEvidence={recipient:t.recipient,decision:a.decision,terms:'G4-demo-consent-v1',created:new Date().toISOString(),mode:'Founder-controlled simulation'};t.originalInvestment=t.originalInvestment??t.investment;t.approvedAt=new Date().toISOString();t.consent=a.decision==='approve'?'Approved (test persona)':'Declined (test persona)';t.investmentStatus=a.decision==='approve'?'Executed (simulation)':'Returned to recipient cash';
   if(a.decision==='decline'){t.cash+=t.investment;t.investment=0;t.refunded=(t.refunded||0)+(t.pricing?.routingFee||0);}
  }
 }else if(a.type==='referral'){
  const name=text(a.name,80,'referred customer name'),t=s.transfers.find(t=>t.id===a.transferId);if(!t||t.status!=='Delivered (simulation)')throw Error('Select a delivered qualifying transfer.');
  if(s.referrals.some(r=>r.transferId===t.id||r.name.toLowerCase()===name.toLowerCase()))throw Error('This referral is already credited.');
  if(s.referrals.length>=5)throw Error('Demo referral budget cap reached.');s.referrals.push({id:crypto.randomUUID(),name,transferId:t.id,reward:1});
 }else if(a.type==='verifyRecipient'){
  if(!s.recipients.some(r=>r.id===a.recipient)||!['Passed (simulation)','Needs review'].includes(a.identity)||!['Passed (simulation)','Needs review'].includes(a.payout)||!['Eligible (simulation)','Ineligible'].includes(a.investment))throw Error('Select valid test onboarding outcomes.');
  const record={recipient:a.recipient,identity:a.identity,payout:a.payout,investment:a.investment,updated:new Date().toISOString()};s.verifications=s.verifications||[];s.verifications=s.verifications.filter(v=>v.recipient!==a.recipient);s.verifications.push(record);
 }else if(a.type==='flag'){
  const t=s.transfers.find(t=>t.id===a.id);if(!t||t.status.startsWith('Failed'))throw Error('Select a pending or delivered transfer.');const reason=text(a.reason,300,'review reason');s.cases=s.cases||[];if(s.cases.some(c=>c.transfer===t.id&&c.status==='Open'))throw Error('An open review already exists for this transfer.');t.reviewStatus='Held';s.cases.unshift({id:crypto.randomUUID(),transfer:t.id,reason,status:'Open',created:new Date().toISOString()});
 }else if(a.type==='reviewCase'){
  const c=s.cases?.find(c=>c.id===a.id);if(!c||c.status!=='Open'||!['clear','reject'].includes(a.decision))throw Error('Select an open case and a valid decision.');const note=text(a.note,300,'decision note'),t=s.transfers.find(t=>t.id===c.transfer)!;if(a.decision==='reject'&&t.status!=='Awaiting settlement')throw Error('Delivered payments cannot be refunded through this review. Clear the case or investigate with the provider.');
  if(a.decision==='reject')mutate(s,{type:'fail',id:t.id});t.reviewStatus=a.decision==='clear'?'Cleared':'Rejected';c.status=a.decision==='clear'?'Cleared':'Rejected';c.note=note;c.resolved=new Date().toISOString();
 }else if(a.type==='reconcile'){
  s.checks=s.checks||[];s.checks.unshift(reconciliation(s));s.checks=s.checks.slice(0,25);
 }else throw Error('Unsupported action.');return s;
}
/** Every HTTP mutation is retryable without duplicating records or spending twice. */
export function applyRequest(source:State,action:unknown,requestKey:string,actor="Founder test persona"):State{
 assertWorkspaceActionAllowed(action); // Also reject replays of retired wallet actions.
 const key=text(requestKey,100,'action reference'),sig=signature(action),s=normalizeState(structuredClone(source));
 const previous=s.requests!.find(r=>r.key===key);if(previous){if(previous.signature!==sig)throw Error('Action reference was reused with different details.');return s;}
 if(s.requests!.length>=10000)throw Error('Demo workspace action limit reached.');
 mutate(s,action);const event=action as Record<string,unknown>;s.audit!.push({id:crypto.randomUUID(),created:new Date().toISOString(),actor,action:String(event.type),target:String(event.id||event.recipient||event.transferId||"workspace")});s.requests!.push({key,signature:sig});return s;
}
