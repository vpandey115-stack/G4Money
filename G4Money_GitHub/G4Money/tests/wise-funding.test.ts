import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmWiseFunding,selectWiseFundingBalance,createWiseSandbox} from '../lib/wise-sandbox.ts';
const balance=(value=100)=>({id:42,currency:'USD',type:'STANDARD',investmentState:'NOT_INVESTED',amount:{value,currency:'USD'}});

test('only an explicit completed BALANCE result confirms funding',()=>{
  assert.equal(confirmWiseFunding({type:'BALANCE',status:'COMPLETED',errorCode:null}),undefined);
  for(const result of [null,{}, {status:'COMPLETED'}, {type:'BANK_TRANSFER',status:'COMPLETED'}, {type:'BALANCE',status:'UNKNOWN'}, {type:'BALANCE',status:'COMPLETED',errorCode:'unexpected.error'}])assert.throws(()=>confirmWiseFunding(result),(e:any)=>e.uncertain===true);
});
test('created funding is pending and cannot be interpreted as a completed debit',()=>{
  assert.throws(()=>confirmWiseFunding({type:'BALANCE',status:'CREATED'}),(e:any)=>e.uncertain===true&&/has not confirmed completion/.test(e.message));
});
test('a rejected HTTP-success funding body reports a safe actionable reason',()=>{
  assert.throws(()=>confirmWiseFunding({type:'BALANCE',status:'REJECTED',errorCode:'balance.unauthorised.missing-security-role',errorMessage:'PRIVATE API TOKEN'}),(e:any)=>e.status===422&&!e.uncertain&&/lacks permission/.test(e.message)&&!e.message.includes('PRIVATE'));
  for(const code of ['PRIVATE SECRET','__proto__',null])assert.throws(()=>confirmWiseFunding({type:'BALANCE',status:'REJECTED',errorCode:code,errorMessage:'PRIVATE SECRET'}),(e:any)=>!e.message.includes('PRIVATE'));
});
test('funding selects the non-invested standard USD balance rather than another currency',()=>{
  assert.deepEqual(selectWiseFundingBalance([{...balance(),id:99,currency:'GBP'},balance()],10000),{id:42,availableMinor:10000});
  for(const value of [null,{},[],[{...balance(),investmentState:'INVESTED'}],[{...balance(),type:'SAVINGS'}],[balance(),balance()]])assert.throws(()=>selectWiseFundingBalance(value,10000));
});
test('insufficient funds and inconsistent currency are rejected precisely',()=>{
  assert.throws(()=>selectWiseFundingBalance([balance(99.99)],10000));
  assert.equal(selectWiseFundingBalance([balance(100.01)],10000).availableMinor,10001);
  assert.throws(()=>selectWiseFundingBalance([{...balance(),amount:{value:100,currency:'EUR'}}],10000));
  assert.throws(()=>selectWiseFundingBalance([balance()],0));
});
test('the adapter reads balances and sends the selected balance ID only to the pinned profile',async()=>{
  const calls:any[]=[];
  const p=createWiseSandbox({token:'PRIVATE',profileId:17},(async(url:any,init:any)=>{calls.push({url,init});return Response.json(init.method==='GET'?[balance()]:{type:'BALANCE',status:'COMPLETED'});}) as typeof fetch);
  const selected=await p.fundingBalance(10000);await p.fund(55,selected.id);
  assert.equal(calls[0].url,'https://api.wise-sandbox.com/2026Q4/profiles/17/balances?types=STANDARD');
  assert.equal(calls[1].url,'https://api.wise-sandbox.com/2026Q4/profiles/17/transfers/55/payments');
  assert.deepEqual(JSON.parse(calls[1].init.body),{type:'BALANCE',balanceId:42});
});
test('a rejected provider funding result propagates instead of being discarded',async()=>{
  const p=createWiseSandbox({token:'PRIVATE',profileId:17},(async()=>Response.json({type:'BALANCE',status:'REJECTED',errorCode:'transfer.insufficient_funds'})) as typeof fetch);
  await assert.rejects(()=>p.fund(55,42),/insufficient available funds/);
});
