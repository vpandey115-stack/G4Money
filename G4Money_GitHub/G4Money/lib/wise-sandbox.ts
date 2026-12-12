import {PilotError,pilotId,pilotUuid,minorAmount,currency,normalizeRequirements,type PilotQuote,type PilotRecipient,type PilotProviderTransfer} from './payment-pilot.ts';
export const wiseSandboxBase='https://api.wise-sandbox.com/2026Q4';
export type WiseSandboxConfig={token:string;profileId:number};
export function wiseSandboxConfig(values:Record<string,unknown>):WiseSandboxConfig {
  const token=values.WISE_SANDBOX_API_TOKEN;
  if(typeof token!=='string'||!token.trim()||token.length>8192||/[\r\n]/.test(token))throw new PilotError('Configure a server-only Wise sandbox API token first.',503);
  let profileId:number;try{profileId=pilotId(values.WISE_SANDBOX_PROFILE_ID);}catch{throw new PilotError('Configure the Wise sandbox profile ID first.',503);}
  return {token:token.trim(),profileId};
}
export function wiseSandboxConfigured(values:Record<string,unknown>){try{wiseSandboxConfig(values);return true;}catch{return false;}}
function recipient(value:any,profileId:number):PilotRecipient{
  if(!value||value.profileId!==profileId||value.active!==true)throw new PilotError('The recipient is not active on the configured sandbox profile.',422);
  const c=currency(value.currency),id=pilotId(value.id),name=value.name?.fullName||[value.name?.firstName,value.name?.lastName].filter(Boolean).join(' ');
  if(typeof name!=='string'||!name.trim()||name.length>150||typeof value.country!=='string'||! /^[A-Z]{2}$/.test(value.country))throw new PilotError('Incomplete sandbox recipient response.',502);
  const bankValue=value.details?.accountNumber||value.details?.iban;const digits=typeof bankValue==='string'?bankValue.replace(/[^a-zA-Z0-9]/g,'').slice(-4):'';
  return {id,profileId,name:name.trim(),currency:c,country:value.country,mask:digits?'•••• '+digits:'Saved provider recipient'};
}
export function normalizeWiseQuote(value:any,input:{sourceMinor:number;recipient:PilotRecipient;percent:number;profileId:number},now=Date.now()):PilotQuote{
  if(!value||value.profile!==input.profileId||value.sourceCurrency!=='USD'||value.targetCurrency!==input.recipient.currency||value.payOut!=='BANK_TRANSFER')throw new PilotError('The provider returned a quote for a different profile or route.',502);
  const option=Array.isArray(value.paymentOptions)?value.paymentOptions.find((o:any)=>o.payIn==='BALANCE'&&o.payOut==='BANK_TRANSFER'&&o.disabled===false):null;
  if(!option)throw new PilotError('Test-balance funding is not available for this quote.',422);
  if(option.sourceCurrency!=='USD'||option.targetCurrency!==input.recipient.currency)throw new PilotError('The provider quote currencies are inconsistent.',502);
  const sourceMinor=minorAmount(option.sourceAmount,'USD'),targetMinor=minorAmount(option.targetAmount,option.targetCurrency);
  const price=option.price?.total?.value;
  if(!price||price.currency!=='USD')throw new PilotError('The provider did not confirm its total price in USD.',502);
  const priceMinor=minorAmount(price.amount,'USD');
  if(sourceMinor!==input.sourceMinor||targetMinor<1||priceMinor>sourceMinor)throw new PilotError('The provider quote amounts are inconsistent.',502);
  const expires=Date.parse(value.expirationTime),rateExpiry=value.rateExpirationTime===undefined?expires:Date.parse(value.rateExpirationTime),expiresAt=Math.min(expires,rateExpiry);
  if(!Number.isFinite(expiresAt)||expiresAt<=now||typeof value.rate!=='number'||!Number.isFinite(value.rate)||value.rate<=0||!['FIXED','FLOATING'].includes(value.rateType))throw new PilotError('The provider quote has no valid price or expiry.',502);
  const notices=Array.isArray(value.notices)?value.notices.filter((n:any)=>typeof n?.text==='string').map((n:any)=>n.text.slice(0,1000)).slice(0,8):[];
  return {id:pilotUuid(value.id),mode:'wise-sandbox',profileId:input.profileId,recipient:input.recipient,sourceCurrency:'USD',targetCurrency:input.recipient.currency,sourceMinor,targetMinor,priceMinor,rate:String(value.rate),rateType:value.rateType,expiresAt,createdAt:now,notices,percent:input.percent,requirements:[],paymentOption:{payIn:'BALANCE',payOut:'BANK_TRANSFER',grossMinor:sourceMinor,feeMinor:priceMinor,netMinor:sourceMinor-priceMinor}};
}
export function normalizeWiseTransfer(value:any):PilotProviderTransfer{
  if(!value||typeof value.status!=='string'||! /^[a-z_]{1,60}$/.test(value.status)||typeof value.hasActiveIssues!=='boolean')throw new PilotError('The provider did not confirm the transfer state.',502,true);
  return {id:pilotId(value.id),quoteId:pilotUuid(value.quoteUuid),transactionId:pilotUuid(value.customerTransactionId),recipientId:pilotId(value.targetAccount),status:value.status,sourceCurrency:currency(value.sourceCurrency),targetCurrency:currency(value.targetCurrency),sourceMinor:minorAmount(value.sourceValue,value.sourceCurrency),targetMinor:minorAmount(value.targetValue,value.targetCurrency),hasIssues:value.hasActiveIssues};
}
export function confirmWiseFunding(value:any){
  if(value?.type==='BALANCE'&&value.status==='COMPLETED'&&!value.errorCode)return;
  if(value?.type==='BALANCE'&&value.status==='REJECTED'){
    const reasons:Record<string,string>={
      'balance.insufficient-funds':'The USD test balance has insufficient available funds.',
      'transfer.insufficient_funds':'The USD test balance has insufficient available funds.',
      'balance.no-balance-for-currency':'No eligible USD test balance is available.',
      'balance.account-not-found':'Wise could not find the selected test balance.',
      'balance.account-inactive':'The selected test balance is inactive.',
      'balance.unauthorised.missing-security-role':'The token lacks permission to fund from this test balance.',
      'balance.payment-option-unavailable':'Balance funding is unavailable for this test transfer.',
      'payment.option-unavailable':'The requested test funding method is unavailable.',
      'transfer.invalid-state':'The provider transfer is not in a fundable state.',
      'payment.exists':'Wise reports an existing funding payment. Inspect its state before continuing.',
      'invalid.request':'Wise rejected the test funding request details.',
    };
    const reason=typeof value.errorCode==='string'&&Object.hasOwn(reasons,value.errorCode)?reasons[value.errorCode]:'Inspect the provider record and configured permissions before continuing.';
    throw new PilotError('Wise rejected test funding. '+reason,422);
  }
  throw new PilotError(value?.type==='BALANCE'&&value.status==='CREATED'?'Wise created a funding request but has not confirmed completion. Refresh this saved transfer; do not fund it again.':'Wise did not confirm completed test funding. Refresh this saved transfer before continuing.',502,true);
}
export function selectWiseFundingBalance(value:any,requiredMinor:number){
  if(!Number.isSafeInteger(requiredMinor)||requiredMinor<1||!Array.isArray(value))throw new PilotError('Wise did not confirm an eligible USD test balance.',502);
  const eligible=value.filter(v=>v?.currency==='USD'&&v.type==='STANDARD'&&v.investmentState==='NOT_INVESTED');
  if(eligible.length!==1)throw new PilotError('Confirm one eligible standard USD test balance before funding.',422);
  const balance=eligible[0];
  if(balance.amount?.currency!=='USD')throw new PilotError('Wise returned inconsistent test balance currencies.',502);
  const availableMinor=minorAmount(balance.amount.value,'USD');
  if(availableMinor<requiredMinor)throw new PilotError('The USD test balance has insufficient available funds.',422);
  return {id:pilotId(balance.id),availableMinor};
}
export function createWiseSandbox(config:WiseSandboxConfig,request:typeof fetch=fetch){
  async function call(path:string,method='GET',body?:unknown,allowEmpty=false){
    let response:Response;
    try{response=await request(wiseSandboxBase+path,{method,redirect:'manual',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json','X-External-Correlation-Id':crypto.randomUUID()},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});}catch{throw new PilotError('Wise sandbox could not confirm the request. Retry the same saved transfer reference if one exists.',502,true);}
    if(!response.ok){const status=response.status===429?429:response.status===401||response.status===403?503:502;throw new PilotError(response.status===401||response.status===403?'Wise sandbox access was declined. Check the token, profile and granted API permissions.':response.status===429?'Wise sandbox rate limit reached. Wait before retrying.':'Wise sandbox declined the request. Check the test route, funding balance and provider requirements.',status,response.status>=500);}
    try{const text=await response.text();if(allowEmpty&&!text.trim())return null;return JSON.parse(text);}catch{throw new PilotError('Wise sandbox returned an unreadable response.',502,true);}
  }
  return {
    async check(){const p=await call('/profiles/'+config.profileId);if(p?.id!==config.profileId||!['PERSONAL','BUSINESS'].includes(p.type)||p.currentState!=='VISIBLE')throw new PilotError('The configured sandbox profile could not be confirmed.',502);return {profileId:config.profileId};},
    async recipients(){const data=await call('/accounts?profileId='+config.profileId+'&currency=GBP%2CEUR%2CINR&active=true&size=20');if(!Array.isArray(data?.content))throw new PilotError('Wise sandbox did not return its recipient list.',502);return {items:data.content.map((r:any)=>recipient(r,config.profileId)),more:data.seekPositionForNext!==null&&data.seekPositionForNext!==undefined};},
    async recipient(id:number){return recipient(await call('/accounts/'+pilotId(id)),config.profileId);},
    async quote(input:{sourceMinor:number;recipient:PilotRecipient;percent:number}){const raw=await call('/profiles/'+config.profileId+'/quotes','POST',{sourceCurrency:'USD',targetCurrency:input.recipient.currency,sourceAmount:input.sourceMinor/100,targetAccount:input.recipient.id,preferredPayIn:'BALANCE',payOut:'BANK_TRANSFER'});return normalizeWiseQuote(raw,{...input,profileId:config.profileId});},
    async checkQuote(q:PilotQuote){const raw=await call('/profiles/'+config.profileId+'/quotes/'+pilotUuid(q.id));return normalizeWiseQuote(raw,{sourceMinor:q.sourceMinor,recipient:q.recipient,percent:q.percent,profileId:config.profileId});},
    async requirements(q:PilotQuote,details:Record<string,string>){return normalizeRequirements(await call('/transfer-requirements','POST',{targetAccount:q.recipient.id,quoteUuid:q.id,details}));},
    async create(q:PilotQuote,requestKey:string,details:Record<string,string>){return normalizeWiseTransfer(await call('/transfers','POST',{targetAccount:q.recipient.id,quoteUuid:q.id,customerTransactionId:pilotUuid(requestKey),details}));},
    async transfer(id:number){return normalizeWiseTransfer(await call('/transfers/'+pilotId(id)));},
    async fundingBalance(requiredMinor:number){return selectWiseFundingBalance(await call('/profiles/'+config.profileId+'/balances?types=STANDARD'),requiredMinor);},
    async fund(id:number,balanceId:number){confirmWiseFunding(await call('/profiles/'+config.profileId+'/transfers/'+pilotId(id)+'/payments','POST',{type:'BALANCE',balanceId:pilotId(balanceId)},true));},
    async cancel(id:number){await call('/transfers/'+pilotId(id)+'/cancel','PUT',undefined,true);},
    async simulate(id:number,state:string){if(!['processing','funds_converted','outgoing_payment_sent','bounced_back','funds_refunded'].includes(state))throw new PilotError('Unsupported test state.');await call('/simulation/transfers/'+pilotId(id)+'/'+state,'GET',undefined,true);},
  };
}
