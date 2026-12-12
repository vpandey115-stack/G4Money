import {allocationMinor,minorAmount,type PilotTransferView} from './payment-pilot';

export type CycleStage='waiting_payout'|'review_required'|'awaiting_consent'|'tracking_order'|'complete'|'stopped';
export type CycleApproval={transferId:string;amount:string;symbol:string;evidence:string};
export type CycleResult={stage:CycleStage;message:string;transfer?:PilotTransferView;allocation?:any;poll:boolean};
export type CycleRequest=(path:string,body?:unknown)=>Promise<any>;
export const cycleIntervalMs=15000;
export const cycleEvidence=(t:PilotTransferView)=>JSON.stringify({quote:t.quote.id,percent:t.quote.percent,source:t.quote.sourceMinor,sourceCurrency:t.quote.sourceCurrency,targetCurrency:t.quote.targetCurrency,observation:t.observed});
const terminal=new Set(['rejected','canceled','cancelled','expired','replaced','done_for_day','stopped','suspended']);
export async function cycleStep(request:CycleRequest,transferId:string,active:()=>boolean,approval?:CycleApproval):Promise<CycleResult>{
 const stop=()=>{if(!active())throw new Error('Cycle stopped. Check saved records before restarting.');};
 const [payments,broker]=await Promise.all([request('/api/payment-pilot'),request('/api/brokerage-pilot')]);stop();
 let transfer=payments.transfers?.find((t:PilotTransferView)=>t.id===transferId) as PilotTransferView|undefined;
 if(!transfer||transfer.mode!=='wise-sandbox'||transfer.quote.sourceCurrency!=='USD'||transfer.quote.percent<=0)throw Error('Choose a saved Wise sandbox remittance with a USD source and a proposed allocation. The regular Send simulator is separate.');
 if(!broker.configured)throw Error('Configure the Alpaca sandbox first.');
 const existing=broker.allocations?.find((a:any)=>a.transferId===transferId);
 if(existing&&existing.state!=='prepared'){
  if(existing.state==='filled')return {stage:'complete',message:'Alpaca reports the saved sandbox order filled. No second order was submitted.',allocation:existing,transfer,poll:false};
  if(terminal.has(existing.state))return {stage:'stopped',message:'Alpaca reports '+existing.state+'. Review the saved order. No replacement was created.',allocation:existing,transfer,poll:false};
  const result=await request('/api/brokerage-pilot',{action:'refreshAllocation',allocationId:existing.id});stop();
  const saved=result.allocations?.find((a:any)=>a.id===existing.id);if(!saved)throw Error('Saved allocation unavailable. Reload records; do not submit a replacement.');
  return {stage:saved.state==='filled'?'complete':terminal.has(saved.state)?'stopped':'tracking_order',message:saved.state==='filled'?'Alpaca reports this sandbox order filled.':('Provider order status: '+saved.state+'. An accepted order may wait for market hours.'),allocation:saved,transfer,poll:saved.state!=='filled'&&!terminal.has(saved.state)};
 }
 const refreshed=await request('/api/payment-pilot',{action:'refresh',mode:'wise-sandbox',transferId});stop();
 transfer=refreshed.snapshot?.transfers?.find((t:PilotTransferView)=>t.id===transferId);if(!transfer)throw Error('The refreshed remittance is unavailable.');
 if(transfer.held||transfer.issue||!['matched','reviewed'].includes(transfer.reconciliation))return {stage:'review_required',message:'Payout review or a provider issue needs attention in International payments pilot. No automatic acceptance or order submission.',transfer,poll:false};
 if(['cancelled','bounced_back','funds_refunded','charged_back'].includes(transfer.providerStatus||''))return {stage:'stopped',message:'The remittance is '+transfer.providerStatus+'. No investment was submitted.',transfer,poll:false};
 if(transfer.providerStatus!=='outgoing_payment_sent')return {stage:'waiting_payout',message:'Wise status: '+(transfer.providerStatus||'unconfirmed')+'. Waiting for provider payout-sent. Complete any sandbox funding or test-stage actions in International payments pilot.',transfer,poll:true};
 if(!approval)return {stage:'awaiting_consent',message:'Provider payout-sent confirmed. Confirm synthetic recipient receipt and approve the exact amount and stock below.',transfer,poll:false};
 if(approval.transferId!==transferId||approval.evidence!==cycleEvidence(transfer))return {stage:'review_required',message:'The remittance changed since the consent screen. Review the refreshed amounts and approve again.',transfer,poll:false};
 const amount=minorAmount(approval.amount,'USD');
 if(amount<100||amount>Math.min(10000,allocationMinor(transfer.quote.sourceMinor,transfer.quote.percent)))throw Error('Use USD 1–100 within the proposed remittance allocation.');
 if(!['AAPL','MSFT','NVDA','AMZN','GOOGL','KO','WMT','PEP','HD','PG','PPG'].includes(approval.symbol))throw Error('Choose a supported stock.');
 if(existing&&(existing.amountMinor!==amount||existing.symbol!==approval.symbol))throw Error('This transfer already has a different prepared allocation. Use its saved amount and stock in the manual controls.');
 stop();
 const result=await request('/api/brokerage-pilot',{action:'createAllocation',transferId,amount:approval.amount,symbol:approval.symbol,receiptConfirmed:true,recipientConsent:true,syntheticBridgeAccepted:true});stop();
 const saved=result.allocations?.find((a:any)=>a.transferId===transferId);if(!saved)throw Error('The submission response was not confirmed. Reload saved records; do not resubmit blindly.');
 return {stage:saved.state==='filled'?'complete':terminal.has(saved.state)?'stopped':'tracking_order',message:saved.state==='filled'?'Alpaca reports the linked sandbox order filled.':'Sandbox order saved: '+saved.state+'. Tracking the same order reference.',transfer,allocation:saved,poll:saved.state!=='filled'&&!terminal.has(saved.state)};
}
