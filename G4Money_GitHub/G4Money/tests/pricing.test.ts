import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quote,initial,mutate,applyRequest,countries,normalizeState} from '../lib/model.ts';
import {basisPoints} from '../lib/pricing.ts';
import {receiptData} from '../lib/receipt.ts';
import {reconciliation} from '../lib/phase.ts';
import {activityCsv} from '../lib/activity.ts';
const intent={type:'transfer',amount:500,currency:'USD',percent:10,recipient:'r2',category:'US stocks',asset:'MSFT',key:'pricing29'};
test('500 USD India example itemizes costs without double charging spread',()=>{
 const q=quote(500,'USD',10,'INR');assert.equal(q.fee,250);assert.equal(q.pricing.routingFee,50);assert.equal(q.pricing.fxSpread,338);assert.equal(q.pricing.cashBeforeSpread,45000);assert.equal(q.investment,5000);assert.equal(q.cash,44662);assert.equal(q.total,50300);assert.equal(Math.round(q.cash*83),3706946);
 assert.equal(q.total-q.cash-q.investment,638);assert.equal(q.total,q.usd+q.fee+q.pricing.routingFee);
});
test('tier boundary is a strict USD 100 threshold and routing never reduces allocation',()=>{
 assert.equal(quote(99.99,'USD',0).fee,300);assert.equal(quote(100,'USD',0).fee,50);assert.equal(quote(500,'USD',10).investment,5000);assert.equal(quote(500,'USD',10).pricing.routingFee,50);
});
test('minimum allocation rejects undersized proposals on the server; cash-only remains available',()=>{
 for(const [amount,pct] of [[50,2],[99.94,10],[199,5],[499.74,2]])assert.throws(()=>quote(amount,'USD',pct,'INR'),/Minimum investment/);
 for(const [amount,pct] of [[100,10],[200,5],[500,2]])assert.equal(quote(amount,'USD',pct,'INR').investment,1000);
 assert.equal(quote(1,'USD',0,'INR').total,400);const s=initial(),before=JSON.stringify(s);assert.throws(()=>applyRequest(s,{...intent,amount:50},'small'),/Minimum investment/);assert.equal(JSON.stringify(s),before);
});
test('cash-only and same-currency quotes charge only applicable components',()=>{
 const q=quote(500,'USD',0,'INR');assert.equal(q.total,50250);assert.equal(q.cash,49625);assert.equal(q.pricing.fxSpread,375);assert.equal(q.pricing.routingFee,0);
 const same=quote(500,'USD',10,'USD');assert.equal(same.cash,45000);assert.equal(same.pricing.fxSpread,0);assert.equal(same.total,50300);
});
test('integer rounding conserves principal across all supported source and destination currencies',()=>{
 for(const [,currency,rate] of countries)for(const [,target] of countries)for(const pct of [0,2,5,10]){
  const q=quote(Math.round(500*rate*100)/100,currency,pct,target);
  assert.equal(q.cash+q.investment+q.pricing.fxSpread,q.usd);assert.equal(q.total,q.usd+q.fee+q.pricing.routingFee);
  for(const n of [q.cash,q.total,q.fee,q.pricing.routingFee,q.pricing.fxSpread])assert.ok(Number.isSafeInteger(n)&&n>=0);
 }
 assert.equal(basisPoints(45000,75),338);assert.equal(basisPoints(1,75),0);assert.throws(()=>basisPoints(1.5,75));
});
test('saved pricing is immutable when unrelated records are normalized; existing historical prices stay intact',()=>{
 const s=initial();mutate(s,intent);const t=s.transfers[0];delete t.pricing;t.fee=500;t.total=50500;t.cash=45000;const before=JSON.stringify(t);const normalized=normalizeState(s);assert.equal(JSON.stringify(normalized.transfers[0]),before);
 const r=receiptData(t,s.recipients[1]);assert.equal(r.rows.find(x=>x.label==='Original sender charge (USD equivalent)')?.value,'USD 505.00');assert.match(r.references.find(x=>x.label==='Pricing policy')!.value,/Historical/);assert.ok(!r.rows.some(x=>/routing/.test(x.label)));
});
test('decline returns the allocation to recipient cash and refunds routing once',()=>{
 let s=applyRequest(initial(),intent,'new29');const id=s.transfers[0].id;s=applyRequest(s,{type:'settle',id},'settle29');s=applyRequest(s,{type:'consent',id,decision:'decline'},'decline29');s=applyRequest(s,{type:'consent',id,decision:'decline'},'decline29');
 const t=s.transfers[0];assert.equal(t.cash,49662);assert.equal(t.investment,0);assert.equal(t.refunded,50);assert.equal(t.total-t.refunded!,50250);assert.equal(reconciliation(s).ok,true);
});
test('approval retains full allocation and full fee snapshot; failure refunds full sender charge',()=>{
 const s=initial();mutate(s,intent);const t=s.transfers[0];mutate(s,{type:'settle',id:t.id});mutate(s,{type:'consent',id:t.id,decision:'approve',eligible:true});assert.equal(t.investment,5000);assert.equal(t.refunded,0);assert.equal(reconciliation(s).ok,true);
 const failed=initial();mutate(failed,intent);mutate(failed,{type:'fail',id:failed.transfers[0].id});assert.equal(failed.transfers[0].refunded,50300);
});
test('receipt and CSV expose version, spread, routing and refund-aware total',()=>{
 const s=initial();mutate(s,intent);const t=s.transfers[0],r=receiptData(t,s.recipients[1]);assert.ok(r.rows.some(x=>/routing/.test(x.label)&&x.value==='USD 0.50'));assert.ok(r.rows.some(x=>/FX spread/.test(x.label)&&x.value==='USD 3.38'));assert.ok(r.rows.some(x=>x.value==='37,069.46 INR'));
 const csv=activityCsv(s.transfers,s.recipients);assert.match(csv,/capstone-29/);assert.match(csv,/Investment routing fee/);assert.match(csv,/"0.50","3.38","450.00","503.00"/);
});
