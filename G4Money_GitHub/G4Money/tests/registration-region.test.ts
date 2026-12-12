import test from 'node:test';
import assert from 'node:assert/strict';
import {registrationRegion,requireRegistrationRegion,requireUnchangedCountry} from '../lib/registration-region.ts';
const request=(country?:unknown)=>{const r=new Request('https://g4.test',{headers:{'CF-IPCountry':'US','X-Country':'US'}});if(country!==undefined)Object.defineProperty(r,'cf',{value:{country}});return r;};
test('all eleven signup countries map to existing country and currency labels',()=>{
 for(const code of ['US','ZW','ZA','GB','CA','IN','KE','NG','BW','AU','DE']){const r=registrationRegion(request(code));assert.equal(r.allowed,true);assert.ok(r.country&&r.currency);assert.equal(requireRegistrationRegion(request(code),r.country),r.country);}
});
test('missing, unsupported and invalid metadata cannot be replaced by spoofed headers',()=>{
 for(const code of [undefined,'CN','XX','T1','us','USA',null,3]){assert.equal(registrationRegion(request(code)).allowed,false);assert.throws(()=>requireRegistrationRegion(request(code),'United States'));}
});
test('country claims cannot mismatch trusted request metadata',()=>{
 assert.throws(()=>requireRegistrationRegion(request('IN'),'United States'),/must match/);
 assert.equal(requireRegistrationRegion(request('IN'),'India'),'India');
});
test('registered countries cannot be changed through profile editing',()=>{
 assert.doesNotThrow(()=>requireUnchangedCountry('India','India'));
 assert.throws(()=>requireUnchangedCountry('India','Canada'),/cannot be changed/);
});
