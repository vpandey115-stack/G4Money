export type TraceAction='reset'|'review'|'payout'|'receipt'|'cash'|'approve'|'change'|'submit';
export type TraceState={observed:number;reviewed:number|null;payout:boolean;receipt:boolean;choice:'cash'|'approve'|null;orders:number;events:{label:string;message:string}[]};
export const initial=(): TraceState=>({observed:8887,reviewed:null,payout:false,receipt:false,choice:null,orders:0,events:[{label:'Hold',message:'The sandbox payout differs from the original quote. Review it before continuing.'}]});
export const money=(cents:number)=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(cents/100);
export function transition(prior:TraceState,action:TraceAction):TraceState{
 const s={...prior,events:[...prior.events]};
 const record=(label:string,message:string)=>{s.events=[{label,message},...s.events].slice(0,50);return s;};
 const stop=(message:string)=>record('Blocked',message);
 const current=s.reviewed===s.observed;
 switch(action){
 case 'reset':return initial();
 case 'review':
   if(s.receipt)return stop('Receipt is already confirmed in this replay.');
   if(current)return record('No change','This exact amount has already been reviewed.');
   s.reviewed=s.observed;return record('Reviewed',money(s.reviewed)+' accepted for this test. The original quote stays at €88.54.');
 case 'payout':
   if(!current)return stop('Review the current payout amount first.');
   if(s.payout)return record('No change','Payout already marked sent.');
   s.payout=true;return record('Payout sent','Simulated provider marked the payout sent. Recipient receipt is still unconfirmed.');
 case 'receipt':
   if(!s.payout||!current)return stop('A reviewed payout must be marked sent first.');
   if(s.receipt)return record('No change','Simulated receipt is already confirmed.');
   s.receipt=true;return record('Received','Synthetic recipient receipt confirmed for '+money(s.observed)+'.');
 case 'cash':
 case 'approve':
   if(!s.receipt||!current)return stop('Confirm the recipient’s receipt before recording a choice.');
   if(s.choice)return stop('A decision is already on record. Reset to try the other branch.');
   s.choice=action;return action==='cash'?record('Cash only','The recipient keeps the full payout. Investment stays disabled.'):record('Consent','The recipient approved a €5 illustrative allocation. An order has not been created.');
 case 'change':
   if(s.receipt)return stop('This replay only allows amount changes before receipt.');
   s.observed+=23;s.reviewed=null;s.payout=false;return record('Review reopened','The observed amount changed to '+money(s.observed)+'. Prior review and payout status cannot unlock the new amount.');
 case 'submit':
   if(!current)return stop('Order blocked until the current amount is reviewed.');
   if(!s.receipt)return stop('Order blocked until receipt is confirmed.');
   if(s.choice!=='approve')return stop(s.choice==='cash'?'The recipient chose cash only. No order created.':'No investment consent on record. No order created.');
   if(s.orders)return record('Duplicate ignored','This scenario already has one test order. Count remains 1.');
   s.orders=1;return record('Test order','One simulated order recorded. No provider request was sent.');
 default: return prior;
 }
}
