import {alpacaSettings,type createAlpacaSandbox,type BrokerOrder} from './alpaca-sandbox.ts';
import {PilotError,pilotUuid,minorAmount,allocationMinor,transferDifferences,type PilotQuote,type PilotProviderTransfer} from './payment-pilot.ts';
import {createWiseSandbox,wiseSandboxConfig} from './wise-sandbox.ts';
type Service=ReturnType<typeof createAlpacaSandbox>;
type Allocation={id:string;owner:string;transfer_id:string;account_id:string;symbol:string;amount_minor:number;client_order_id:string;provider_order_id:string|null;state:string;observation:string|null;consent_at:number;lease_until:number;lease_token:string|null;created:number;updated:number};
export function createBrokerPilot(db:D1Database,owner:string,values:Record<string,unknown>,broker:Service,request:typeof fetch=fetch){
 const audit=(kind:string,id:string)=>db.prepare('INSERT INTO g4_pilot_audit(owner,kind,entity,created) VALUES(?,?,?,?)').bind(owner,kind,id,Date.now());
 async function list(){const rows=await db.prepare('SELECT * FROM g4_broker_allocations WHERE owner=? ORDER BY created DESC LIMIT 50').bind(owner).all<Allocation>();return rows.results.map(r=>({id:r.id,transferId:r.transfer_id,accountId:r.account_id,symbol:r.symbol,amountMinor:r.amount_minor,clientOrderId:r.client_order_id,providerOrderId:r.provider_order_id,state:r.state,order:r.observation?JSON.parse(r.observation):null,consentAt:r.consent_at,updated:r.updated}));}
 async function row(id:unknown){const a=await db.prepare('SELECT * FROM g4_broker_allocations WHERE owner=? AND id=?').bind(owner,pilotUuid(id)).first<Allocation>();if(!a)throw new PilotError('This allocation is unavailable.',404);if(a.account_id!==alpacaSettings(values).accountId)throw new PilotError('This record belongs to a different sandbox brokerage account.',409);return a;}
 async function save(a:Allocation,o:BrokerOrder,lease:string){
  if(o.clientOrderId!==a.client_order_id||o.symbol!==a.symbol||o.side!=='buy'||o.notional===null||minorAmount(o.notional,'USD')!==a.amount_minor||a.provider_order_id&&a.provider_order_id!==o.id)throw new PilotError('Broker order references or amount differ from the saved allocation.',409);
  const result=await db.batch([db.prepare('UPDATE g4_broker_allocations SET provider_order_id=?,state=?,observation=?,lease_until=0,lease_token=NULL,updated=? WHERE id=? AND owner=? AND lease_token=?').bind(o.id,o.status,JSON.stringify(o),Date.now(),a.id,owner,lease),audit('Alpaca sandbox order state confirmed: '+o.status,a.id)]);if(!result[0].meta.changes)throw new PilotError('Another request updated this allocation. Refresh.',409);
 }
 async function lease(a:Allocation){const token=crypto.randomUUID(),time=Date.now();const r=await db.prepare('UPDATE g4_broker_allocations SET lease_until=?,lease_token=? WHERE id=? AND owner=? AND lease_until<=? AND updated=?').bind(time+90000,token,a.id,owner,time,a.updated).run();if(!r.meta.changes)throw new PilotError('Another request is checking this allocation. Wait before refreshing.',409);return token;}
 async function eligibleTransfer(id:unknown){
  const t=await db.prepare('SELECT t.*,q.data quote_data FROM g4_pilot_transfers t JOIN g4_pilot_quotes q ON q.id=t.quote_id WHERE t.id=? AND t.owner=?').bind(pilotUuid(id),owner).first<any>();
  if(!t||t.held||t.issue||!['matched','reviewed'].includes(t.reconciliation)||t.provider_status!=='outgoing_payment_sent'||!t.observation)throw new PilotError('Confirm the remittance payout-sent state and resolve its review flags first.',409);
  const q=JSON.parse(t.quote_data) as PilotQuote;
  if(q.percent===0)throw new PilotError('This remittance has no proposed investment allocation.',409);
  if(t.mode==='wise-sandbox'){
   const config=wiseSandboxConfig(values);if(config.profileId!==q.profileId)throw new PilotError('The Wise sandbox profile changed.',409);
   const observed=await createWiseSandbox(config,request).transfer(t.provider_id);
   if(observed.status!=='outgoing_payment_sent'||observed.hasIssues||JSON.stringify(observed)!==t.observation)throw new PilotError('The provider record changed. Refresh it in the payments pilot before investing.',409);
  }
  return {t,q};
 }
 async function execute(body:any){
  if(body.action==='createAllocation'){
   if(body.receiptConfirmed!==true||body.recipientConsent!==true||body.syntheticBridgeAccepted!==true)throw new PilotError('Confirm synthetic receipt, recipient consent and the separately funded sandbox bridge.');
   const {t,q}=await eligibleTransfer(body.transferId),amount=minorAmount(body.amount,'USD');
   if(amount<100||amount>Math.min(10000,allocationMinor(q.sourceMinor,q.percent)))throw new PilotError('Use USD 1–100 within the remittance’s proposed percentage of the sender amount.');
   const symbol=typeof body.symbol==='string'?body.symbol:'';if(!['AAPL','MSFT','NVDA','AMZN','GOOGL','KO','WMT','PEP','HD','PG','PPG'].includes(symbol))throw new PilotError('Choose a supported stock.');
   const c=alpacaSettings(values),id=crypto.randomUUID(),time=Date.now();
   await db.prepare("INSERT OR IGNORE INTO g4_broker_allocations(id,owner,transfer_id,account_id,symbol,amount_minor,client_order_id,state,consent_at,created,updated) VALUES(?,?,?,?,?,?,?,'prepared',?,?,?)").bind(id,owner,t.id,c.accountId,symbol,amount,'g4-remit-'+id,time,time,time).run();
   const existing=await db.prepare('SELECT * FROM g4_broker_allocations WHERE owner=? AND transfer_id=?').bind(owner,t.id).first<Allocation>();if(!existing)throw new PilotError('The allocation could not be saved.',503);
   if(existing.symbol!==symbol||existing.amount_minor!==amount||existing.account_id!==c.accountId)throw new PilotError('This remittance already has a different allocation. Open its saved record.',409);
   if(existing.state!=='prepared')return {allocations:await list(),message:'Saved allocation retained. Refresh its order; no duplicate order was submitted.'};
   const token=await lease(existing);
   // Persist an attempt before calling Alpaca. An uncertain response can only be read/recovered, never blindly re-sent.
   let attempted=false,accountLocked=false;
   try{
     await db.prepare('INSERT OR IGNORE INTO g4_broker_account_locks(account_id) VALUES(?)').bind(c.accountId).run();
     const accountLock=await db.prepare('UPDATE g4_broker_account_locks SET lease_until=?,lease_token=? WHERE account_id=? AND lease_until<=?').bind(Date.now()+90000,token,c.accountId,Date.now()).run();
     if(!accountLock.meta.changes)throw new PilotError('Another investment is checking the sandbox account. Wait before retrying this saved allocation.',409);accountLocked=true;
     const order=await broker.createOrder(symbol,amount,existing.client_order_id,async()=>{
     const mark=await db.prepare("UPDATE g4_broker_allocations SET state='submission_unconfirmed',updated=? WHERE id=? AND owner=? AND lease_token=? AND state='prepared'").bind(Date.now(),existing.id,owner,token).run();
     if(!mark.meta.changes)throw new PilotError('The allocation changed. Refresh before continuing.',409);attempted=true;
   });await save(existing,order,token);}
   catch(e){await db.batch([db.prepare('UPDATE g4_broker_allocations SET lease_until=0,lease_token=NULL,updated=? WHERE id=? AND owner=? AND lease_token=?').bind(Date.now(),existing.id,owner,token),audit(attempted?'Alpaca attempt needs inspection; do not resubmit':'Alpaca preflight declined; no order submitted',existing.id)]);throw e;}
   finally{if(accountLocked)await db.prepare('UPDATE g4_broker_account_locks SET lease_until=0,lease_token=NULL WHERE account_id=? AND lease_token=?').bind(c.accountId,token).run();}
   return {allocations:await list()};
  }
  if(body.action==='refreshAllocation'){
   const a=await row(body.allocationId),token=await lease(a);
   try{const o=a.provider_order_id?await broker.order(a.provider_order_id):(await broker.orders()).find(o=>o.clientOrderId===a.client_order_id);
    if(!o)throw new PilotError('No matching order was found in the latest 500 orders. Inspect Alpaca using the saved client reference. G4Money will not automatically resubmit.',409);
    await save(a,o,token);
   }catch(e){await db.prepare('UPDATE g4_broker_allocations SET lease_until=0,lease_token=NULL WHERE id=? AND owner=? AND lease_token=?').bind(a.id,owner,token).run();throw e;}
   return {allocations:await list()};
  }
  throw new PilotError('Unsupported brokerage action.');
 }
 return {list,execute};
}
