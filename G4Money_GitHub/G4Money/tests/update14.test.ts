import test from 'node:test';
import assert from 'node:assert/strict';
import {createAlpacaSandbox,alpacaStatus,ALPACA_AUTH,ALPACA_SANDBOX,normalizeBrokerOrder} from '../lib/alpaca-sandbox.ts';
import {parseFxRate,fxFreshness,convertFx} from '../lib/fx-data.ts';
import {normalizeWiseQuote,normalizeWiseTransfer} from '../lib/wise-sandbox.ts';
import {transferDifferences,transferFinancialEvidence} from '../lib/payment-pilot.ts';
import {initial,applyRequest} from '../lib/model.ts';
import {receiptData} from '../lib/receipt.ts';
import {workspaceMenu,pageFromHash} from '../lib/workspace-navigation.ts';
const accountId='e08ef7df-8a88-4a76-bd89-08f2fc33c0e2',orderId='3f6a68e1-3b78-4861-8e14-f5bad5c50c02',qid='94ec91ca-87a8-49fe-a93d-729db8a95486',key='9559f39c-1393-48c0-94d0-bb47bd52581a';
const values={ALPACA_SANDBOX_CLIENT_ID:'private-client',ALPACA_SANDBOX_CLIENT_SECRET:'private-secret',ALPACA_SANDBOX_ACCOUNT_ID:accountId};
const order=()=>({id:orderId,client_order_id:'g4-remit-'+qid,symbol:'AAPL',side:'buy',status:'accepted',notional:'5.00',filled_qty:'0',filled_avg_price:null,created_at:'2026-10-20T21:00:00Z'});
const acct=()=>({id:accountId,status:'ACTIVE',currency:'USD',cash:'50.00',buying_power:'100.00',trading_blocked:false,account_blocked:false});
test('Alpaca client credentials use the sandbox auth host and are reused without reaching clients',async()=>{
 let auth=0;const urls:string[]=[];
 const b=createAlpacaSandbox(values,(async(url:any,init:any)=>{urls.push(url);assert.equal(init.redirect,'manual');if(url===ALPACA_AUTH){auth++;assert.equal(init.method,'POST');assert.equal(init.headers['Content-Type'],'application/x-www-form-urlencoded');const body=new URLSearchParams(init.body);assert.equal(body.get('client_secret'),'private-secret');return Response.json({token_type:'Bearer',access_token:'private-token',expires_in:900});}assert.equal(init.headers.Authorization,'Bearer private-token');return Response.json(url.endsWith('/account')?acct():[]);}) as typeof fetch);
 const snapshots=await Promise.all([b.snapshot(),b.snapshot()]);assert.equal(auth,1);assert.ok(urls.every(u=>u.startsWith(ALPACA_SANDBOX)||u===ALPACA_AUTH));assert.ok(!JSON.stringify(snapshots).includes('private'));assert.equal(snapshots[0].account.cash,'50.00');
});
test('missing settings, provider failures and redirects never expose upstream bodies or secrets',async()=>{
 assert.equal(alpacaStatus({}).configured,false);
 for(const status of [302,401,429,500]){const b=createAlpacaSandbox(values,(async()=>Response.json({secret:'private-secret'},{status})) as typeof fetch);await assert.rejects(()=>b.snapshot(),(e:any)=>!e.message.includes('private-secret'));}
});
test('accepted orders retain null average fill rather than inventing a price',()=>{const o=normalizeBrokerOrder(order());assert.equal(o.status,'accepted');assert.equal(o.filledQty,'0');assert.equal(o.filledAveragePrice,null);assert.throws(()=>normalizeBrokerOrder({...order(),filled_qty:'NaN'}));});
test('a sandbox order uses only cash, reserves pending buys and sends no commission',async()=>{
 const calls:any[]=[];let cash='50.00',open:any[]=[];
 const b=createAlpacaSandbox(values,(async(url:any,init:any)=>{calls.push({url,init});if(url===ALPACA_AUTH)return Response.json({token_type:'Bearer',access_token:'token',expires_in:900});if(url.endsWith('/account'))return Response.json({...acct(),cash});if(url.endsWith('/v1/assets/AAPL'))return Response.json({symbol:'AAPL',status:'active',tradable:true,fractionable:true});if(init.method==='POST')return Response.json(order());return Response.json(open);}) as typeof fetch);
 let marked=0;await b.createOrder('AAPL',500,'g4-remit-'+qid,async()=>{marked++;});assert.equal(marked,1);const body=JSON.parse(calls.find(c=>c.init.method==='POST'&&c.url!==ALPACA_AUTH).init.body);assert.equal(body.notional,'5.00');assert.equal(body.side,'buy');assert.equal(body.extended_hours,false);assert.ok(!('commission' in body));
 cash='4.99';await assert.rejects(()=>b.createOrder('AAPL',500,'g4-remit-'+qid));cash='50.00';open=[{...order(),notional:'49.00'}];await assert.rejects(()=>b.createOrder('AAPL',500,'g4-remit-'+qid));assert.equal(marked,1);
});
test('FX validates symbol, positive rate and provider timestamp; closed-market data becomes stale',()=>{
 const now=Date.parse('2026-10-21T12:00:00Z'),raw={symbol:'USD/INR',rate:83.123456789,timestamp:now/1000};const q=parseFxRate(raw,'USD/INR',now);assert.equal(q.rate,'83.123456789');assert.equal(q.stale,false);assert.equal(fxFreshness(q,now+301000).stale,true);
 for(const bad of [{...raw,symbol:'EUR/INR'},{...raw,rate:0},{...raw,rate:NaN},{...raw,timestamp:now/1000+120}])assert.throws(()=>parseFxRate(bad,'USD/INR',now));
});
test('FX forward and inverse conversions round once in cents and reject invalid amounts',()=>{
 assert.equal(convertFx('100.01','83.123456789'),'8313.18');assert.equal(convertFx('8312.35','83.123456789',true),'100.00');assert.equal(convertFx('0','83.123456789'),'0.00');for(const amount of ['1.001','-1','1e3','NaN',''])assert.equal(convertFx(amount,'83.123456789'),null);
});
test('Wise gross and net representations reconcile exactly while actual floating payout changes remain visible',()=>{
 const recipient={id:702926231,profileId:30627335,name:'Synthetic',currency:'EUR' as const,country:'BE',mask:'•••• 2935'};
 const q=normalizeWiseQuote({id:qid,profile:30627335,sourceCurrency:'USD',targetCurrency:'EUR',payOut:'BANK_TRANSFER',rate:.892699,rateType:'FLOATING',expirationTime:new Date(Date.now()+60000).toISOString(),paymentOptions:[{disabled:false,payIn:'BALANCE',payOut:'BANK_TRANSFER',sourceCurrency:'USD',targetCurrency:'EUR',sourceAmount:100,targetAmount:88.54,price:{total:{value:{amount:.82,currency:'USD'}}}}]},{sourceMinor:10000,recipient,percent:5,profileId:30627335});
 const t=normalizeWiseTransfer({id:2149476510,quoteUuid:qid,customerTransactionId:key,targetAccount:recipient.id,status:'processing',sourceCurrency:'USD',sourceValue:99.18,targetCurrency:'EUR',targetValue:88.54,hasActiveIssues:false});assert.deepEqual(transferDifferences(q,t,key),[]);assert.deepEqual(q.paymentOption,{payIn:'BALANCE',payOut:'BANK_TRANSFER',grossMinor:10000,feeMinor:82,netMinor:9918});
 t.targetMinor=8887;assert.deepEqual(transferDifferences(q,t,key),['Recipient amount or currency']);const evidence=transferFinancialEvidence(t);assert.equal(transferFinancialEvidence({...t,status:'funds_converted'}),evidence);assert.notEqual(transferFinancialEvidence({...t,targetMinor:8888}),evidence);assert.equal(q.targetMinor,8854);
});
test('new transfers have no rewards or deductions and legacy receipts preserve original charges',()=>{
 let s=applyRequest(initial(),{type:'transfer',amount:100,currency:'USD',percent:10,category:'US stocks',asset:'AAPL',recipient:'r2',key:'new'},'new');s=applyRequest(s,{type:'settle',id:s.transfers[0].id},'settle');const t=s.transfers[0];assert.equal(t.cash+t.investment+(t.pricing?.fxSpread||0),t.usd);assert.equal(t.total,10060);assert.equal(t.coins,0);assert.equal(receiptData(t).rows.some(r=>/reward/i.test(r.label)),false);
 const historic={...t,pricing:undefined,rewardPolicy:undefined,total:10350,cash:8950,coins:1};const r=receiptData(historic);assert.ok(r.rows.some(r=>r.label==='Historical sender reward contribution'));assert.ok(r.rows.some(r=>r.label==='Original sender charge (USD equivalent)'&&r.value.includes('103.50')));
 assert.throws(()=>applyRequest(s,{type:'referral',name:'Friend',transferId:t.id},'retired'));assert.equal(workspaceMenu('member',true).some(g=>g.label==='Rewards'),false);assert.equal(pageFromHash('#wallets-rewards','member',true),'Overview');
});
