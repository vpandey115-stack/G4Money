/** Shared pilot types and validation. This module contains no provider credentials. */
export type PilotMode = 'fixture' | 'wise-sandbox';
export type PilotCurrency = 'USD' | 'GBP' | 'EUR' | 'INR';
export const pilotCurrencies: PilotCurrency[] = ['USD', 'GBP', 'EUR', 'INR'];
export const pilotTerms = 'G4-PAYMENT-SANDBOX-2026-10-10';
export const pilotEvidenceItems = [
  {id:'entity',label:'Company and ownership records'},
  {id:'legal',label:'G4Money activity and legal role review'},
  {id:'coverage',label:'US state and receiving-country coverage'},
  {id:'partner',label:'Provider agreement and production approval'},
  {id:'financialCrime',label:'AML, sanctions and fraud responsibilities'},
  {id:'consumer',label:'Disclosures, refunds and error handling'},
  {id:'custody',label:'Funding, custody and customer exit arrangements'},
  {id:'technical',label:'Security, reconciliation and operational testing'},
  {id:'brokerage',label:'Recipient eligibility and brokerage arrangements'},
] as const;
export type EvidenceId = typeof pilotEvidenceItems[number]['id'];
export type PilotEvidence = {status:'not_started'|'in_progress'|'recorded';reference:string};
export type PilotScope = {entityName:string;formation:'not_formed'|'in_progress'|'registered';usState:string;receivingCountry:string;evidence:Record<EvidenceId,PilotEvidence>};
export type PilotRecipient = {id:number;profileId:number;name:string;currency:PilotCurrency;country:string;mask:string};
export type PilotRequirement = {key:string;label:string;required:boolean;minLength:number;maxLength:number;pattern:string|null;options:{value:string;label:string}[]};
export type PilotQuote = {id:string;recordId?:string;mode:PilotMode;profileId:number;recipient:PilotRecipient;sourceCurrency:'USD';targetCurrency:PilotCurrency;sourceMinor:number;targetMinor:number;priceMinor:number;rate:string;rateType:string;expiresAt:number;createdAt:number;notices:string[];percent:number;requirements:PilotRequirement[];paymentOption?:{payIn:'BALANCE';payOut:'BANK_TRANSFER';grossMinor:number;feeMinor:number;netMinor:number}};
export type PilotProviderTransfer = {id:number;quoteId:string;transactionId:string;recipientId:number;status:string;sourceCurrency:PilotCurrency;targetCurrency:PilotCurrency;sourceMinor:number;targetMinor:number;hasIssues:boolean};
export type PilotTransferView = {id:string;mode:PilotMode;quote:PilotQuote;requestKey:string;providerId:number|null;state:string;providerStatus:string|null;observed:PilotProviderTransfer|null;held:boolean;reconciliation:'not_checked'|'matched'|'mismatch'|'reviewed';differences:string[];lastChecked:number|null;fundingStarted:boolean;created:number;updated:number;lastSimulation:string|null;nextSimulationAt:number;issue:string|null};
export type PilotCase = {id:string;transferId:string;kind:'payment_error'|'cancellation'|'review';note:string;status:'open'|'reviewing'|'resolved';resolution:string;created:number;updated:number};
export type PilotSnapshot = {scope:PilotScope;version:number;configured:boolean;connection:{checkedAt:number;profileId:number}|null;quotes:PilotQuote[];transfers:PilotTransferView[];events:{providerId:number;state:string;occurredAt:number;receivedAt:number}[];cases:PilotCase[];audit:{kind:string;entity:string;created:number}[];liveEnabled:false};

export class PilotError extends Error {
  status:number;
  uncertain:boolean;
  constructor(message:string,status=400,uncertain=false){super(message);this.name='PilotError';this.status=status;this.uncertain=uncertain;}
}
export function pilotMode(value:unknown):PilotMode{if(value!=='fixture'&&value!=='wise-sandbox')throw new PilotError('Choose local rehearsal or Wise sandbox. Production payments are unavailable.');return value;}
export function pilotUuid(value:unknown){if(typeof value!=='string'||! /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value))throw new PilotError('A valid request reference is required.');return value.toLowerCase();}
export function pilotId(value:unknown){const number=typeof value==='string'&&/^\d{1,16}$/.test(value)?Number(value):value;if(typeof number!=='number'||!Number.isSafeInteger(number)||number<1)throw new PilotError('A valid sandbox profile or recipient ID is required.');return number;}
export function currency(value:unknown):PilotCurrency{if(!pilotCurrencies.includes(value as PilotCurrency))throw new PilotError('This pilot tests USD, GBP, EUR and INR only.');return value as PilotCurrency;}
/** All supported pilot currencies use two minor-unit decimals. Unsupported currencies fail closed. */
export function minorAmount(value:unknown,c:unknown){currency(c);const text=typeof value==='number'&&Number.isFinite(value)?String(value):value;if(typeof text!=='string'||!/^\d{1,12}(\.\d{1,2})?$/.test(text))throw new PilotError('The amount must have at most two decimal places.');const [whole,fraction='']=text.split('.');const amount=Number(whole)*100+Number(fraction.padEnd(2,'0'));if(!Number.isSafeInteger(amount))throw new PilotError('The amount is outside this pilot’s range.');return amount;}
export function pilotAmount(value:unknown){const amount=minorAmount(value,'USD');if(amount<100||amount>100000)throw new PilotError('Use a test amount from $1 to $1,000.');return amount;}
export function allocationMinor(target:number,percent:number){if(!Number.isSafeInteger(target)||target<0||!Number.isSafeInteger(percent)||![0,2,5,10].includes(percent))throw new PilotError('Invalid proposed allocation.');return Math.floor(target/100)*percent+Math.round((target%100)*percent/100);}
export function moneyMinor(amount:number,c: PilotCurrency){return new Intl.NumberFormat('en-US',{style:'currency',currency:c,currencyDisplay:'code'}).format(amount/100);}
export function emptyPilotScope():PilotScope{return {entityName:'',formation:'not_formed',usState:'',receivingCountry:'',evidence:Object.fromEntries(pilotEvidenceItems.map(item=>[item.id,{status:'not_started',reference:''}])) as Record<EvidenceId,PilotEvidence>};}
const usStates=new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));
function boundedText(value:unknown,max:number,label:string){if(typeof value!=='string'||value.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))throw new PilotError('Check '+label+'.');return value.trim();}
export function scopeInput(value:any):PilotScope {
  if(!value||!['not_formed','in_progress','registered'].includes(value.formation))throw new PilotError('Choose the company formation status.');
  const usState=boundedText(value.usState,2,'the first US state').toUpperCase();if(usState&&!usStates.has(usState))throw new PilotError('Use a two-letter US state abbreviation, such as FL.');
  const evidence={} as Record<EvidenceId,PilotEvidence>;
  for(const item of pilotEvidenceItems){const entry=value.evidence?.[item.id];if(!entry||!['not_started','in_progress','recorded'].includes(entry.status))throw new PilotError('Check the launch evidence status.');const reference=boundedText(entry.reference,600,'the evidence reference');if(entry.status==='recorded'&&!reference)throw new PilotError('Add a reference before recording evidence.');evidence[item.id]={status:entry.status,reference};}
  return {entityName:boundedText(value.entityName,120,'the legal entity name'),formation:value.formation,usState,receivingCountry:boundedText(value.receivingCountry,80,'the receiving country'),evidence};
}
const detailKeys=new Set(['reference','sourceOfFunds','sourceOfFundsOther','transferPurpose','transferPurposeSubTransferPurpose','transferPurposeInvoiceNumber','transferNature']);
export function transferDetails(value:unknown):Record<string,string>{if(!value||typeof value!=='object'||Array.isArray(value))throw new PilotError('Provide the test transfer details.');const result:Record<string,string>={};for(const [key,v] of Object.entries(value)){if(!detailKeys.has(key))throw new PilotError('This transfer detail is not supported in the pilot.');result[key]=boundedText(v,200,'the transfer details');}return result;}
export function validateRequirements(requirements:PilotRequirement[],details:Record<string,string>){for(const field of requirements){const value=details[field.key]||'';if(!value&&!field.required)continue;if(value.length<field.minLength||value.length>field.maxLength||field.required&&!value)throw new PilotError('Check '+field.label+'.');if(field.options.length&&!field.options.some(option=>option.value===value))throw new PilotError('Select an available '+field.label+'.');if(field.pattern){let rule:RegExp;try{rule=new RegExp(field.pattern);}catch{throw new PilotError('This route’s validation requires additional integration work.');}if(!rule.test(value))throw new PilotError('Check '+field.label+'.');}}
}
export function normalizeRequirements(value:unknown):PilotRequirement[]{
  if(!Array.isArray(value))throw new PilotError('The provider did not confirm transfer requirements.',502);
  const fields:PilotRequirement[]=[];
  for(const group of value){if(group?.type!=='transfer'||!Array.isArray(group.fields))throw new PilotError('Unsupported provider requirements. Use a different test route.',502);for(const outer of group.fields){const entries=Array.isArray(outer?.group)?outer.group:[outer];for(const f of entries){if(!f||typeof f!=='object')throw new PilotError('Incomplete provider requirements.',502);const key=typeof f.key==='string'?f.key.replace(/^details\./,''):'';if(!detailKeys.has(key)||!['text','select'].includes(f.type)||f.refreshRequirementsOnChange!==undefined&&typeof f.refreshRequirementsOnChange!=='boolean')throw new PilotError('This route needs an additional requirements integration.',422);const options=Array.isArray(f.valuesAllowed)?f.valuesAllowed.map((option:any)=>({value:boundedText(String(option.key),200,'the provider option'),label:boundedText(String(option.name),150,'the provider option name')})):[];if(f.type==='select'&&!options.length)throw new PilotError('The provider did not supply the route’s options.',502);const maxLength=f.maxLength===undefined?200:Number(f.maxLength),minLength=f.minLength===undefined?(f.required?1:0):Number(f.minLength);if(!Number.isSafeInteger(maxLength)||maxLength<1||maxLength>200||!Number.isSafeInteger(minLength)||minLength<0||minLength>maxLength)throw new PilotError('This route’s limits need an additional integration.',422);const pattern=f.validationRegexp===undefined||f.validationRegexp===null?null:boundedText(f.validationRegexp,400,'the provider validation');fields.push({key,label:boundedText(String(f.name||outer.name||key),150,'the provider field name'),required:f.required===true,minLength,maxLength,pattern,options});}}}
  if(fields.length>12||new Set(fields.map(f=>f.key)).size!==fields.length)throw new PilotError('Unsupported provider requirement structure.',422);return fields;
}
export function transferDifferences(q:PilotQuote,t:PilotProviderTransfer,requestKey:string){const differences:string[]=[];if(t.quoteId!==q.id)differences.push('Quote reference');if(t.transactionId!==requestKey)differences.push('Request reference');if(t.recipientId!==q.recipient.id)differences.push('Recipient reference');if(t.sourceCurrency!==q.sourceCurrency||![q.sourceMinor,q.paymentOption?.netMinor??q.sourceMinor-q.priceMinor].includes(t.sourceMinor))differences.push('Sender amount or currency');if(t.targetCurrency!==q.targetCurrency||t.targetMinor!==q.targetMinor)differences.push('Recipient amount or currency');return differences;}
export function providerStatusLabel(status:string|null){const labels:Record<string,string>={incoming_payment_waiting:'Awaiting test funding',processing:'Processing',funds_converted:'Currency converted',outgoing_payment_sent:'Payout sent by provider',bounced_back:'Payout returned',funds_refunded:'Provider reports refund',cancelled:'Cancelled',charged_back:'Funding charged back',unknown:'Provider state needs review'};return status?labels[status]||'Provider state: '+status:'No provider confirmation';}
export const simulationStates=['processing','funds_converted','outgoing_payment_sent','bounced_back','funds_refunded'] as const;
export function nextSimulation(last:string|null){if(last===null)return 'processing';const index=simulationStates.indexOf(last as typeof simulationStates[number]);return index>=0?simulationStates[index+1]||null:null;}
export function caseInput(value:any){if(!value||!['payment_error','cancellation','review'].includes(value.kind))throw new PilotError('Choose a support case type.');const note=boundedText(value.note,1200,'the test case description');if(!note)throw new PilotError('Describe the test case.');return {kind:value.kind as PilotCase['kind'],note};}

/** Stable financial evidence: a later status transition does not erase an amount review. */
export function transferFinancialEvidence(t:PilotProviderTransfer){return JSON.stringify([t.id,t.quoteId,t.transactionId,t.recipientId,t.sourceCurrency,t.targetCurrency,t.sourceMinor,t.targetMinor]);}
