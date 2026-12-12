import {countries,type Transfer,type Recipient} from './model.ts';
export type ReceiptTransfer=Omit<Transfer,'key'|'company'|'companyCountry'|'purpose'>&Partial<Pick<Transfer,'company'|'companyCountry'|'purpose'>>;
export type ReceiptData={reference:string;created:string;recipient:string;destination:string;payment:string;investmentStatus:string;rows:{label:string;value:string;emphasis?:boolean}[];references:{label:string;value:string}[]};
const usd=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',currencyDisplay:'code'}).format(value/100);
const amount=(value:number,currency:string)=>new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value/100)+' '+currency;
export function receiptData(t:ReceiptTransfer,recipient?:Recipient):ReceiptData{
 const destination=countries.find(c=>c[0]===recipient?.country);
 const cashLabel=t.status==='Awaiting settlement'?'Recipient cash - pending':t.status.startsWith('Failed')?'Recipient cash - not delivered':'Recipient cash - delivered';
 const rows=[{label:'Sending amount',value:amount(t.amount,t.currency)},
  {label:'Transfer principal (USD equivalent)',value:usd(t.usd)},
  {label:'Transfer fee',value:usd(t.fee)},

  {label:'Original sender charge (USD equivalent)',value:usd(t.total),emphasis:true},
  {label:'Refund (USD equivalent)',value:usd(t.refunded||0)},
  {label:cashLabel+' (USD equivalent)',value:usd(t.cash),emphasis:true}];
 if(t.pricing){rows.splice(3,0,{label:'Investment software routing fee (sender-paid)',value:usd(t.pricing.routingFee)},{label:'Cash allocation before FX spread',value:usd(t.pricing.cashBeforeSpread)},{label:`FX spread (${t.pricing.spreadBps/100}% of cash allocation, included in payout)`,value:usd(t.pricing.fxSpread)});rows.push({label:'Net sender charge after refunds',value:usd(t.total-(t.refunded||0))});}
 if(destination)rows.push({label:cashLabel+' (local currency)',value:amount(Math.round(t.cash*(t.pricing?.targetRate??destination[2])),t.pricing?.targetCurrency??destination[1]),emphasis:true});
 rows.push({label:'Original investment allocation',value:usd(t.originalInvestment??t.investment)},
  {label:'Current investment allocation',value:usd(t.investment)+(t.asset?' / '+t.asset:'')});
 if(t.rewardPolicy!=='retired'){rows.push({label:'Historical sender reward contribution',value:usd(50)},{label:'Historical recipient reward deduction',value:usd(50)});}
 const references=[{label:'Pricing policy',value:t.pricing?'Proposed commercial pricing v29 · simulation only':'Historical saved pricing · not recalculated'},{label:'Recipient consent',value:t.consent},
  {label:'Payment reference',value:t.paymentReference||'Not settled'},
  {label:'Investment order reference',value:t.orderReference||'No executed order'},
  {label:'Sending FX (illustrative)',value:`1 USD = ${t.rate} ${t.currency}`}];
 if(destination)references.push({label:'Destination FX (illustrative)',value:`1 USD = ${t.pricing?.targetRate??destination[2]} ${t.pricing?.targetCurrency??destination[1]} (before any disclosed spread)`});
 if(t.company)references.push({label:'Business / purpose',value:[t.company,t.companyCountry,t.purpose].filter(Boolean).join(' / ')});
 return {reference:t.id,created:new Date(t.created).toISOString(),recipient:recipient?.name||'Recipient unavailable',destination:[recipient?.country,recipient?.method,recipient?.bank?.name,recipient?.bank?.last4?'ending '+recipient.bank.last4:''].filter(Boolean).join(' / '),payment:t.status,investmentStatus:t.investmentStatus,rows,references};
}
