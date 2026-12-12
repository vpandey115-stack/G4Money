import {PilotError,pilotUuid,minorAmount} from './payment-pilot.ts';
export const ALPACA_SANDBOX='https://broker-api.sandbox.alpaca.markets';
export const ALPACA_AUTH='https://authx.sandbox.alpaca.markets/v1/oauth2/token';
type Settings=Record<string,unknown>;
export function alpacaSettings(values:Settings){
 const field=(key:string)=>{const v=values[key];if(typeof v!=='string'||!v.trim()||v.length>8192||/[\r\n]/.test(v))throw new PilotError('Configure the Alpaca sandbox client ID, client secret and test account ID on the server.',503);return v.trim();};
 return {clientId:field('ALPACA_SANDBOX_CLIENT_ID'),clientSecret:field('ALPACA_SANDBOX_CLIENT_SECRET'),accountId:pilotUuid(field('ALPACA_SANDBOX_ACCOUNT_ID'))};
}
export function alpacaStatus(values:Settings){let configured=false;try{alpacaSettings(values);configured=true;}catch{}return {provider:'Alpaca',environment:'sandbox',configured,liveOrdersEnabled:false,fundingEnabled:false,customerOnboardingEnabled:false,remittanceInvestmentOnly:true};}
export function brokerDecimal(value:unknown,nullable=false):string|null{
 if(nullable&&(value===null||value===undefined))return null;
 const text=typeof value==='number'&&Number.isFinite(value)?String(value):value;
 if(typeof text!=='string'||! /^-?\d{1,15}(\.\d{1,12})?$/.test(text))throw new PilotError('Alpaca returned an invalid numeric field. Refresh before continuing.',502);
 return text;
}
export type BrokerOrder={id:string;clientOrderId:string;symbol:string;side:string;status:string;notional:string|null;filledQty:string;filledAveragePrice:string|null;createdAt:string;filledAt:string|null};
export function normalizeBrokerOrder(v:any):BrokerOrder{
 if(typeof v?.client_order_id!=='string'||v.client_order_id.length>128||! /^[A-Z0-9.\-]{1,20}$/.test(v.symbol)||!['buy','sell'].includes(v.side)||! /^[a-z_]{1,50}$/.test(v.status)||!Number.isFinite(Date.parse(v.created_at)))throw new PilotError('Alpaca returned an incomplete order.',502);
 return {id:pilotUuid(v.id),clientOrderId:v.client_order_id,symbol:v.symbol,side:v.side,status:v.status,notional:brokerDecimal(v.notional,true),filledQty:brokerDecimal(v.filled_qty)!,filledAveragePrice:brokerDecimal(v.filled_avg_price,true),createdAt:v.created_at,filledAt:v.filled_at||null};
}
export function createAlpacaSandbox(values:Settings,request:typeof fetch=fetch,now=Date.now){
 let token='',expires=0,inflight:Promise<string>|null=null,lastSuccessfulCheck:string|null=null;
 async function json(url:string,init:RequestInit){
  let response:Response;try{response=await request(url,{...init,redirect:'manual',signal:AbortSignal.timeout(12000)});}catch{throw new PilotError('Alpaca sandbox did not confirm the request. Refresh saved orders before taking another action.',502,true);}
  if(!response.ok){await response.body?.cancel();throw new PilotError(response.status===401||response.status===403?'Alpaca sandbox access was declined. Check server credentials and permissions.':response.status===429?'Alpaca rate limit reached. Wait before refreshing.':'Alpaca sandbox declined the request. Inspect the account and order in its sandbox dashboard.',response.status===429?429:502,response.status>=500);}
  try{const raw=await response.text();if(raw.length>1500000)throw Error();return JSON.parse(raw);}catch{throw new PilotError('Alpaca returned an unreadable response. Refresh the saved record.',502,true);}
 }
 async function bearer(){
  if(token&&expires>now()+60000)return token;if(inflight)return inflight;
  const c=alpacaSettings(values);
  inflight=(async()=>{const data=await json(ALPACA_AUTH,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:c.clientId,client_secret:c.clientSecret}).toString()});
   if(String(data.token_type).toLowerCase()!=='bearer'||typeof data.access_token!=='string'||!data.access_token||/[\r\n]/.test(data.access_token)||!Number.isFinite(Number(data.expires_in))||Number(data.expires_in)<60||Number(data.expires_in)>86400)throw new PilotError('Alpaca did not return a valid sandbox access token.',502);
   token=data.access_token;expires=now()+Number(data.expires_in)*1000;return token;})();
  try{return await inflight;}finally{inflight=null;}
 }
 async function call(path:string,method='GET',body?:unknown){return json(ALPACA_SANDBOX+path,{method,headers:{Authorization:'Bearer '+await bearer(),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});}
 const accountPath=()=>'/v1/trading/accounts/'+alpacaSettings(values).accountId;
 async function account(){const c=alpacaSettings(values),v=await call(accountPath()+'/account');
  if(v?.id!==c.accountId||v.currency!=='USD'||typeof v.status!=='string'||typeof v.trading_blocked!=='boolean'||typeof v.account_blocked!=='boolean')throw new PilotError('Alpaca returned a different or incomplete test account.',502);
  return {id:c.accountId,status:v.status,currency:'USD' as const,cash:brokerDecimal(v.cash)!,buyingPower:brokerDecimal(v.buying_power)!,tradingBlocked:v.trading_blocked,accountBlocked:v.account_blocked};
 }
 async function orders(){const v=await call(accountPath()+'/orders?status=all&limit=500&direction=desc');if(!Array.isArray(v)||v.length>500)throw new PilotError('Alpaca did not confirm the order list.',502);return v.map(normalizeBrokerOrder);}
 return {
  status:()=>({...alpacaStatus(values),lastSuccessfulCheck}),account,orders,
  async snapshot(){const a=await account();const [o,p]=await Promise.all([orders(),call(accountPath()+'/positions')]);if(!Array.isArray(p)||p.length>500)throw new PilotError('Alpaca did not confirm the holdings list.',502);
   const positions=p.map(v=>{if(! /^[A-Z0-9.\-]{1,20}$/.test(v.symbol))throw new PilotError('Invalid holding symbol.',502);return {symbol:v.symbol,qty:brokerDecimal(v.qty),averageEntryPrice:brokerDecimal(v.avg_entry_price),marketValue:brokerDecimal(v.market_value,true),unrealizedProfitLoss:brokerDecimal(v.unrealized_pl,true)};});lastSuccessfulCheck=new Date(now()).toISOString();return {account:a,orders:o.slice(0,50),positions,checkedAt:lastSuccessfulCheck,ordersLimitedTo:50};},
  async order(id:string){return normalizeBrokerOrder(await call(accountPath()+'/orders/'+pilotUuid(id)));},
  async createOrder(symbol:string,amountMinor:number,clientOrderId:string,beforeSubmit:()=>Promise<void>=async()=>{}){
   if(!['AAPL','MSFT','NVDA','AMZN','GOOGL','KO','WMT','PEP','HD','PG','PPG'].includes(symbol)||!Number.isSafeInteger(amountMinor)||amountMinor<100||amountMinor>10000||! /^g4-remit-[a-f0-9-]{36}$/.test(clientOrderId))throw new PilotError('Invalid remittance investment details.');
   const [a,asset]=await Promise.all([account(),call('/v1/assets/'+symbol)]);
   if(a.status!=='ACTIVE'||a.accountBlocked||a.tradingBlocked||asset?.symbol!==symbol||asset.status!=='active'||asset.tradable!==true||asset.fractionable!==true)throw new PilotError('This test account or fractional stock is not eligible for an order.',409);
   // Cash-only cap: do not use margin buying power. Reserve all open buy orders conservatively.
   const open=(await orders()).filter(o=>o.side==='buy'&&!['filled','canceled','expired','rejected','replaced','done_for_day'].includes(o.status));
   let reserved=0;for(const o of open){if(o.notional===null)throw new PilotError('An open share-quantity order needs review before another investment.',409);reserved+=minorAmount(o.notional,'USD');}
   if(Number(a.cash)<0||minorAmount(a.cash,'USD')-reserved<amountMinor)throw new PilotError('Not enough unreserved sandbox cash. Fund the synthetic brokerage account separately; G4Money holds no balance.',409);
   await beforeSubmit();
   return normalizeBrokerOrder(await call(accountPath()+'/orders','POST',{symbol,notional:(amountMinor/100).toFixed(2),side:'buy',type:'market',time_in_force:'day',extended_hours:false,client_order_id:clientOrderId}));
  }
 };
}
