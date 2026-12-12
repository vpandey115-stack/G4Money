import {assets, type Transfer, type Recipient} from './model.ts';

export type ActivityFilters={search:string;status:string;recipient:string;from:string;to:string};
const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
export function localDay(value:string){
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return '';
 return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function filterActivity(transfers:Transfer[],recipients:Recipient[],filters:ActivityFilters){
 const names=new Map(recipients.map(r=>[r.id,r.name]));
 const query=filters.search.trim().toLowerCase();
 if(filters.from&&filters.to&&filters.from>filters.to)return [];
 return transfers.filter(t=>{
  const day=localDay(t.created);
  const text=[t.id,names.get(t.recipient)||'',t.company,t.asset,t.paymentReference,t.orderReference].join(' ').toLowerCase();
  return text.includes(query)&&(!filters.recipient||t.recipient===filters.recipient)
   &&(!filters.from||(dayPattern.test(filters.from)&&day>=filters.from))
   &&(!filters.to||(dayPattern.test(filters.to)&&day<=filters.to))
   &&(filters.status==='All statuses'||(filters.status==='Pending'&&t.status==='Awaiting settlement')
    ||(filters.status==='Delivered'&&t.status==='Delivered (simulation)')||(filters.status==='Failed'&&t.status.startsWith('Failed')));
 }).sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)||b.id.localeCompare(a.id));
}
export function activityTotals(transfers:Transfer[]){
 return {count:transfers.length,pending:transfers.filter(t=>t.status==='Awaiting settlement').length,
  deliveredUsd:transfers.filter(t=>t.status==='Delivered (simulation)').reduce((sum,t)=>sum+t.usd,0),
  refundedUsd:transfers.reduce((sum,t)=>sum+(t.refunded||0),0)};
}
// Quote every cell and neutralize spreadsheet formulas in user-entered values.
function cell(value:unknown){let text=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(text)||/^[\t\r\n]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
export function activityCsv(transfers:Transfer[],recipients:Recipient[]){
 const names=new Map(recipients.map(r=>[r.id,r]));
 const headers=['Record type','Transfer reference','Created (ISO)','Recipient','Destination country','Sending currency','Sending amount','Principal (USD equivalent)','Fee (USD)','Sender charge (USD)','Refund (USD)','Cash allocation (USD equivalent)','Investment allocation (USD equivalent)','Asset','Payment status','Investment status','Company','Purpose','Payment reference','Order reference','Pricing policy','Investment routing fee (USD)','FX spread (USD, included in payout)','Cash before spread (USD equivalent)','Net sender charge after refunds (USD)'];
 const rows=transfers.map(t=>{const r=names.get(t.recipient);return ['Simulation',t.id,t.created,r?.name||'Unavailable',r?.country||'',t.currency,(t.amount/100).toFixed(2),(t.usd/100).toFixed(2),(t.fee/100).toFixed(2),(t.total/100).toFixed(2),((t.refunded||0)/100).toFixed(2),(t.cash/100).toFixed(2),(t.investment/100).toFixed(2),t.asset,t.status,t.investmentStatus,t.company,t.purpose,t.paymentReference,t.orderReference,t.pricing?.version||'historical',((t.pricing?.routingFee||0)/100).toFixed(2),((t.pricing?.fxSpread||0)/100).toFixed(2),((t.pricing?.cashBeforeSpread??t.cash)/100).toFixed(2),((t.total-(t.refunded||0))/100).toFixed(2)];});
 return '\uFEFF'+[headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
// Copy editable fields only. Settlement, consent and idempotency IDs never carry over.
export function repeatTransferFields(t:Transfer){
 const category=Object.hasOwn(assets,t.category)?t.category:'US stocks';
 const choices=assets[category as keyof typeof assets];
 return {amount:String(t.amount/100),currency:t.currency,recipient:t.recipient,percent:String(t.percent),category,
  asset:choices.includes(t.asset)?t.asset:choices[0],company:t.company||'',companyCountry:t.companyCountry||'United States',purpose:t.company?t.purpose:'Family support'};
}
