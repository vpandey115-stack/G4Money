import test from 'node:test';
import assert from 'node:assert/strict';
import {priceTracking,centredPriceDomain,priceGradientOffset,newYorkDay} from '../lib/investment-chart.ts';
import {series} from '../lib/market-data.ts';

const now=new Date('2026-10-13T23:00:00Z');
const quote=(values:[string,number][])=>series('AAPL','twelve-data',values.map(([day,priceMicros])=>({day,priceMicros,priceCents:Math.round(priceMicros/10000)})),now.toISOString(),now.toISOString(),now);
const purchase={id:'purchase:test',symbol:'AAPL',kind:'purchase' as const,startedAt:'2026-10-09T19:00:00Z',basisPriceMicros:200123456,basisPriceDate:'2026-10-08',principalCents:10000,fictionalBasis:false};

test('purchase baseline stays fixed across rising and falling market closes',()=>{
 const r=priceTracking(purchase,quote([['2026-10-08',200123456],['2026-10-09',210123456],['2026-10-12',190123456],['2026-10-13',205123456]]));
 assert.equal(r.points[0].priceMicros,200123456);assert.equal(r.points[0].percent,0);
 assert.equal(r.points[1].changeMicros,10000000);assert.equal(r.points[2].changeMicros,-10000000);assert.equal(r.status,'current');
 assert.equal(r.latestPriceMicros,205123456);assert.equal(r.points.at(-1)?.priceMicros,205123456);
});
test('the chart has a symmetric axis around the exact saved purchase price',()=>{
 const r=priceTracking(purchase,quote([['2026-10-09',210123456],['2026-10-12',190123456]])),d=centredPriceDomain(purchase.basisPriceMicros,r.points);
 assert.ok(Math.abs((d[0]+d[1])/2-purchase.basisPriceMicros/1000000)<1e-10);
 assert.ok(d[0]<190.123456&&d[1]>210.123456);assert.equal(priceGradientOffset(purchase.basisPriceMicros,r.points),.5);
});
test('weekend purchases do not invent a Saturday or Sunday closing price',()=>{
 const weekend={...purchase,startedAt:'2026-10-10T15:00:00Z',basisPriceDate:'2026-10-09'},q=quote([['2026-10-08',199000000],['2026-10-09',200123456]]),r=priceTracking(weekend,q);
 assert.equal(r.status,'waiting');assert.equal(r.points.length,1);assert.equal(r.latestPriceMicros,null);assert.equal(r.latestPriceDate,'2026-10-09');
 const monday=priceTracking(weekend,quote([...q.bars.map(b=>[b.day,b.priceMicros] as [string,number]),['2026-10-12',205000000]]));
 assert.deepEqual(monday.points.map(p=>p.day),['2026-10-10','2026-10-12']);assert.equal(monday.points[0].priceMicros,r.points[0].priceMicros);assert.ok(monday.points[1].percent>0);
});
test('later purchases of the same stock have independent starting prices',()=>{
 const q=quote([['2026-10-09',210000000],['2026-10-12',220000000],['2026-10-13',215000000]]),a=priceTracking(purchase,q),b=priceTracking({...purchase,id:'purchase:second',startedAt:'2026-10-13T16:00:00Z',basisPriceDate:'2026-10-12',basisPriceMicros:220000000},q);
 assert.ok(a.points.at(-1)!.percent>0);assert.ok(b.points.at(-1)!.percent<0);assert.equal(a.points[0].priceMicros,200123456);assert.equal(b.points[0].priceMicros,220000000);
});
test('missing and stale feeds never label the starting price as a current valuation',()=>{
 const r=priceTracking(purchase),q=quote([['2026-10-09',210000000]]),s=priceTracking(purchase,{...q,stale:true});
 assert.equal(r.status,'unavailable');assert.equal(r.latestPriceMicros,null);assert.equal(r.points.length,1);assert.equal(s.status,'unavailable');assert.equal(s.latestPriceMicros,null);assert.equal(s.points[1].priceMicros,210000000);
 const reviewed=priceTracking(purchase,{...q,stale:true,error:'Corporate action review required.'});assert.equal(reviewed.status,'review');assert.equal(reviewed.points.length,1);
});
test('remittance benchmarks start at actual tracking time without fabricated prior returns',()=>{
 const r=priceTracking({...purchase,id:'allocation:test',kind:'allocation',startedAt:'2026-10-12T16:00:00Z',basisPriceDate:'2026-10-09'},quote([['2026-10-08',180000000],['2026-10-09',200123456],['2026-10-12',210000000]]));
 assert.equal(r.points[0].source,'tracking-start');assert.ok(r.points.every(p=>p.day>='2026-10-12'));assert.equal(r.points.length,2);
});
test('a truncated provider window marks a gap instead of inventing intervening observations',()=>{
 const r=priceTracking({...purchase,startedAt:'2026-01-01T12:00:00Z',basisPriceDate:'2025-12-31'},quote([['2026-10-12',210000000]]));assert.equal(r.missingEarlierPrices,true);assert.equal(r.points.length,2);
});
test('purchase-day labels follow New York dates across UTC midnight and DST',()=>{
 assert.equal(newYorkDay(new Date('2026-10-10T02:00:00Z')),'2026-10-09');assert.equal(newYorkDay(new Date('2026-12-01T04:30:00Z')),'2026-11-30');assert.throws(()=>priceTracking({...purchase,basisPriceMicros:0}));
});
