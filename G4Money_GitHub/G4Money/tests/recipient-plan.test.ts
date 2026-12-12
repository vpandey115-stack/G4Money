import test from 'node:test';
import assert from 'node:assert/strict';
import {allocationScenario,planInput,decisionImpact} from '../lib/recipient-plan.ts';
test('private planning inputs preserve exact cents and allow zero cash preference',()=>{assert.deepEqual(planInput({name:' Education ',target:'1000.01',reserve:'12.67'}),{name:'Education',targetCents:100001,reserveCents:1267});assert.equal(planInput({name:'Goal',target:'1',reserve:'0'}).reserveCents,0);});
test('invalid precision, negative values, huge amounts and blank goals are rejected',()=>{for(const target of ['-1','1.001','1e3','1000001','0.99',NaN])assert.throws(()=>planInput({name:'Goal',target,reserve:'0'}));assert.throws(()=>planInput({name:' ',target:'100',reserve:'0'}));});
test('approval does not debit the allocation twice and decline increases available cash',()=>{const r=decisionImpact(10000,1000,12000);assert.equal(r.approveCash,10000);assert.equal(r.declineCash,11000);assert.equal(r.shortfall,2000);assert.equal(r.belowPreference,true);});
test('loss examples are explicitly calculated from allocation, not available cash',()=>{const r=decisionImpact(10000,1001,5000);assert.equal(r.lossExample,200);assert.equal(r.valueAfterLoss,801);assert.equal(r.approveCash,10000);assert.equal(r.belowPreference,false);});
test('decision amounts reject invalid ledger values',()=>{assert.throws(()=>decisionImpact(-1,100));assert.throws(()=>decisionImpact(100,1.5));});

test('interactive loss scenarios preserve cents at zero and total loss',()=>{assert.deepEqual(allocationScenario(1001,0),{lossCents:0,valueCents:1001});assert.deepEqual(allocationScenario(1001,100),{lossCents:1001,valueCents:0});for(let p=0;p<=100;p++){const s=allocationScenario(1001,p);assert.equal(s.lossCents+s.valueCents,1001);}assert.throws(()=>allocationScenario(1001,101));});
