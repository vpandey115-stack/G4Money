import {createRequire} from 'node:module';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const require=createRequire(import.meta.resolve('wrangler')),{Miniflare,createFetchMock,fetch:mockFetch}=require('miniflare');
const fetchMock=createFetchMock();fetchMock.disableNetConnect();
const auth=fetchMock.get('https://pilot-fixture.supabase.co');
const owner={id:'pilot-owner',email:'founder@example.test',email_confirmed_at:'2026-10-10'},member={id:'pilot-member',email:'member@example.test',email_confirmed_at:'2026-10-10'};
auth.intercept({path:'/auth/v1/otp',method:'POST'}).reply(200,{}).persist();
for(const [user,token] of [[owner,'owner-access'],[member,'member-access']]){
  auth.intercept({path:'/auth/v1/verify',method:'POST'}).reply(200,{access_token:token,expires_in:3600});
  auth.intercept({path:'/auth/v1/user',method:'GET',headers:{authorization:'Bearer '+token}}).reply(200,user).persist();
}
const prefix='/2026Q4';
const providerRecipients=[{id:901,profileId:17,currency:'GBP',country:'GB',name:{fullName:'Synthetic GBP recipient'},type:'sort_code',active:true,details:{accountNumber:'12340001'}}];
const quoteMap=new Map(),transferMap=new Map();let createCount=0,fundCount=0,nextTransfer=101,simulateCount=0,quoteChanged=false,creationTimeout=false,amountChanged=false,fundDelayed=false,usdAvailable=1000000,fundRejected=false;
async function outbound(req){
  const url=new URL(req.url);
  if(url.origin!=='https://api.wise-sandbox.com')return mockFetch(req,{dispatcher:fetchMock});
  assert.equal(req.headers.get('Authorization'),'Bearer PRIVATE-PILOT-TOKEN');
  assert.ok(url.pathname.startsWith(prefix+'/'),'all provider calls pin the reviewed API version');
  const path=url.pathname.slice(prefix.length),method=req.method;
  if(path==='/profiles/17')return Response.json({id:17,type:'BUSINESS',currentState:'VISIBLE'});
  if(path==='/accounts')return Response.json({content:providerRecipients,seekPositionForNext:20});
  if(path==='/accounts/901')return Response.json(providerRecipients[0]);
  if(path==='/profiles/17/balances')return Response.json([{id:42,currency:'USD',type:'STANDARD',investmentState:'NOT_INVESTED',amount:{value:usdAvailable,currency:'USD'}}]);
  if(path==='/profiles/17/quotes'&&method==='POST'){
    const body=await req.json();assert.equal(body.preferredPayIn,'BALANCE');assert.equal(body.payOut,'BANK_TRANSFER');assert.equal(body.targetAccount,901);
    const q={id:randomUUID(),profile:17,sourceCurrency:'USD',targetCurrency:'GBP',payOut:'BANK_TRANSFER',rate:.8,rateType:'FIXED',expirationTime:new Date(Date.now()+900000).toISOString(),paymentOptions:[{disabled:false,payIn:'BALANCE',payOut:'BANK_TRANSFER',sourceCurrency:'USD',targetCurrency:'GBP',sourceAmount:body.sourceAmount,targetAmount:Number(((body.sourceAmount-1)*.8).toFixed(2)),price:{total:{value:{amount:1,currency:'USD'}}}}]};quoteMap.set(q.id,q);return Response.json(q);
  }
  if(path.startsWith('/profiles/17/quotes/')&&method==='GET'){const q=structuredClone(quoteMap.get(path.split('/').at(-1)));if(quoteChanged)q.paymentOptions[0].targetAmount=Number((q.paymentOptions[0].targetAmount+.01).toFixed(2));return Response.json(q);}
  if(path==='/transfer-requirements')return Response.json([{type:'transfer',fields:[{group:[{key:'reference',name:'Reference',type:'text',required:true,maxLength:10}]}]}]);
  if(path==='/transfers'&&method==='POST'){
    const body=await req.json();createCount++;let t=[...transferMap.values()].find(t=>t.customerTransactionId===body.customerTransactionId);
    if(!t){const q=quoteMap.get(body.quoteUuid);t={id:nextTransfer++,quoteUuid:q.id,customerTransactionId:body.customerTransactionId,targetAccount:body.targetAccount,status:'incoming_payment_waiting',sourceCurrency:'USD',targetCurrency:'GBP',sourceValue:q.paymentOptions[0].sourceAmount,targetValue:q.paymentOptions[0].targetAmount,hasActiveIssues:false};transferMap.set(t.id,t);}if(creationTimeout)return Response.json({error:'provider-secret-private'},{status:503});return Response.json(t);
  }
  if(/^\/transfers\/[0-9]+$/.test(path)&&method==='GET'){const t=structuredClone(transferMap.get(Number(path.split('/').at(-1))));if(amountChanged)t.targetValue=Number((t.targetValue+.01).toFixed(2));return Response.json(t);}
  if(/^\/profiles\/17\/transfers\/[0-9]+\/payments$/.test(path)&&method==='POST'){assert.deepEqual(await req.json(),{type:'BALANCE',balanceId:42});fundCount++;const id=Number(path.split('/').at(-2));if(fundRejected)return Response.json({type:'BALANCE',status:'REJECTED',errorCode:'balance.unauthorised.missing-security-role',errorMessage:'provider-secret-private'});if(!fundDelayed)transferMap.get(id).status='processing';return Response.json({type:'BALANCE',status:'COMPLETED'});}
  if(path.startsWith('/simulation/transfers/')&&method==='GET'){simulateCount++;const parts=path.split('/'),id=Number(parts.at(-2));transferMap.get(id).status=parts.at(-1);return new Response(null,{status:204});}
  if(/^\/transfers\/[0-9]+\/cancel$/.test(path)&&method==='PUT'){transferMap.get(Number(path.split('/').at(-2))).status='cancelled';return new Response(null,{status:204});}
  throw Error('Unexpected provider request: '+method+' '+path);
}
const moduleRoot=new URL('../dist/server/',import.meta.url),modulePaths=(await readdir(moduleRoot,{recursive:true})).filter(p=>p.endsWith('.js')).sort((a,b)=>a==='index.js'?-1:b==='index.js'?1:a.localeCompare(b));
const options={modules:modulePaths.map(p=>({type:'ESModule',path:new URL(p,moduleRoot).pathname})),modulesRoot:moduleRoot.pathname,scriptPath:new URL('index.js',moduleRoot).pathname,modulesRules:[{type:'ESModule',include:['**/*.js'],fallthrough:true}],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:{DB:'g4-pilot-test'},bindings:{SUPABASE_URL:'https://pilot-fixture.supabase.co',SUPABASE_PUBLISHABLE_KEY:'fixture-key',SESSION_ENCRYPTION_KEY:Buffer.alloc(32,9).toString('base64'),G4_OWNER_ACCOUNT_ID:owner.id,WISE_SANDBOX_API_TOKEN:'PRIVATE-PILOT-TOKEN',WISE_SANDBOX_PROFILE_ID:'17',WISE_SANDBOX_WEBHOOK_SUBSCRIPTION_ID:'11111111-2222-4333-8444-555555555555'},outboundService:outbound};
const mf=new Miniflare(options);let checks=0,cookie='';
function check(condition,message){assert.ok(condition,message);checks++;}
async function request(path,{method='GET',body,headers={},anonymous=false,raw}={}){return mf.dispatchFetch('https://g4.test'+path,{cf:{country:'US'},redirect:'manual',method,headers:{Origin:'https://g4.test',...(!anonymous&&cookie?{Cookie:cookie}:{}),...(body||raw?{'Content-Type':'application/json'}:{}),...headers},body:raw|| (body?JSON.stringify(body):undefined)});}
async function action(body,expected=200){const response=await request('/api/payment-pilot',{method:'POST',body:{mode:'fixture',...body}}),data=await response.json();check(response.status===expected,body.action+' returns '+expected+': '+JSON.stringify(data));return data;}
async function snapshot(){const r=await request('/api/payment-pilot');check(r.status===200,'founder pilot snapshot');return r.json();}
async function signup(user){await request('/api/auth/request',{method:'POST',body:{email:user.email,mode:'signup',profile:{country:'United States'}},anonymous:true});const response=await request('/api/auth/verify',{method:'POST',anonymous:true,body:{email:user.email,code:'123456',mode:'signup',profile:{name:user===owner?'Pilot founder':'Pilot member',country:'United States'}}});check(response.status===200,'verified email profile created');return response.headers.get('Set-Cookie').split(';')[0];}
const accept=q=>({action:'submit',mode:q.mode,quoteId:q.recordId,requestKey:randomUUID(),details:{reference:'G4 TEST'},accepted:true,terms:'G4-PAYMENT-SANDBOX-2026-10-10'});
try{
  const db=await mf.getD1Database('DB');for(const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort()){for(const statement of (await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8')).split(';').map(s=>s.replaceAll('--> statement-breakpoint','').trim()).filter(Boolean))await db.prepare(statement).run();}
  check((await request('/api/payment-pilot',{anonymous:true})).status===401,'anonymous cannot view pilot');
  check((await request('/api/payment-pilot',{anonymous:true,headers:{'oai-authenticated-user-id':owner.id}})).status===401,'forged identity headers cannot view pilot');
  const ownerCookie=await signup(owner),memberCookie=await signup(member);cookie=memberCookie;
  check((await request('/api/payment-pilot')).status===403,'verified nonfounder cannot view pilot');check((await request('/api/payment-pilot',{method:'POST',body:{action:'check',mode:'fixture'}})).status===403,'verified nonfounder cannot mutate pilot');cookie=ownerCookie;
  let data=await snapshot();check(data.liveEnabled===false&&data.connection===null&&data.configured,'settings presence is not connection success or production approval');
  const opening=(await db.prepare('SELECT profile_id,balance_cents,version FROM g4_accounts ORDER BY profile_id').all()).results;
  check((await request('/api/payment-pilot',{method:'POST',body:{action:'check',mode:'fixture'},headers:{Origin:'https://evil.test'}})).status===403,'cross-origin mutation blocked');
  check((await request('/api/payment-pilot',{method:'POST',raw:'x'.repeat(16001)})).status===413,'oversized JSON request bounded');
  await action({action:'check',mode:'production'},400);await action({action:'quote',recipientId:901,amount:'100.001',percent:5},400);
  data=(await action({action:'save_scope',scope:data.scope,version:0})).snapshot;check(data.version===1,'launch evidence save is versioned');await action({action:'save_scope',scope:data.scope,version:0},409);check((await snapshot()).version===1,'stale checklist save cannot overwrite newer evidence');
  data.scope.evidence.partner.status='recorded';await action({action:'save_scope',scope:data.scope,version:1},400);
  const recipients=await action({action:'recipients'});check(recipients.recipients.length===3&&recipients.more===false,'fictional recipients available without provider call');
  const q=(await action({action:'quote',recipientId:901,amount:'100.01',percent:5})).quote;check(q.sourceMinor===10001&&q.mode==='fixture'&&q.notices[0].includes('fictional'),'fictional quote identified and saved with exact sender cents');
  const accepted=accept(q);await action({...accepted,accepted:false},400);await action({...accepted,details:{}},400);
  data=(await action(accepted)).snapshot;let t=data.transfers.find(t=>t.quote.recordId===q.recordId);check(t&&t.reconciliation==='matched'&&t.providerStatus==='incoming_payment_waiting','accepted quote records an unfunded transfer');
  await action(accepted);check((await snapshot()).transfers.length===1,'repeated submission reference returns one saved transfer');await action({...accepted,details:{reference:'CHANGED'}},409);await action({...accepted,requestKey:randomUUID()},409);
  await action({action:'fund',transferId:t.id,mode:'wise-sandbox'},400);await action({action:'hold',transferId:t.id,held:true});await action({action:'fund',transferId:t.id},409);await action({action:'hold',transferId:t.id,held:false});
  data=(await action({action:'fund',transferId:t.id})).snapshot;t=data.transfers.find(x=>x.id===t.id);check(t.fundingStarted&&t.providerStatus==='processing','local funding only changes isolated test records');await action({action:'fund',transferId:t.id},409);
  for(const state of ['processing','funds_converted','outgoing_payment_sent','bounced_back','funds_refunded']){data=(await action({action:'simulate',transferId:t.id})).snapshot;check(data.transfers.find(x=>x.id===t.id).providerStatus===state,'local rehearsal reaches '+state);}
  await action({action:'simulate',transferId:t.id},409);await action({action:'cancel',transferId:t.id},409);
  const caseRequest={action:'case',transferId:t.id,requestKey:randomUUID(),kind:'payment_error',note:'Test returned payout and error handling'};data=(await action(caseRequest)).snapshot;await action(caseRequest);check((await snapshot()).cases.length===1,'duplicate case reference does not create another internal case');await action({...caseRequest,note:'Different case'},409);const savedCase=data.cases[0];await action({action:'resolve_case',caseId:savedCase.id,status:'resolved',resolution:''},400);data=(await action({action:'resolve_case',caseId:savedCase.id,status:'resolved',resolution:'Provider simulation reached refunded; no real refund issued.'})).snapshot;check(data.cases[0].status==='resolved','internal case resolution recorded');
  const qCancel=(await action({action:'quote',recipientId:902,amount:'50',percent:0})).quote;data=(await action(accept(qCancel))).snapshot;const tc=data.transfers.find(x=>x.quote.recordId===qCancel.recordId);data=(await action({action:'cancel',transferId:tc.id})).snapshot;check(data.transfers.find(x=>x.id===tc.id).providerStatus==='cancelled','unfunded local cancellation confirms actual saved state');
  const concurrentQuote=(await action({action:'quote',recipientId:901,amount:'30',percent:0})).quote,concurrentRequest=accept(concurrentQuote);
  const concurrentSubmissions=await Promise.all([1,2].map(()=>request('/api/payment-pilot',{method:'POST',body:concurrentRequest})));check(concurrentSubmissions.some(r=>r.status===200)&&concurrentSubmissions.every(r=>[200,409].includes(r.status)),'overlapping submits return one record or an explicit conflict');
  data=await snapshot();const concurrentTransfer=data.transfers.find(x=>x.quote.recordId===concurrentQuote.recordId);check(data.transfers.filter(x=>x.quote.recordId===concurrentQuote.recordId).length===1,'concurrent identical submissions never create two transfers');
  const concurrentFunding=await Promise.all([1,2].map(()=>request('/api/payment-pilot',{method:'POST',body:{action:'fund',mode:'fixture',transferId:concurrentTransfer.id}})));check(concurrentFunding.filter(r=>r.status===200).length===1&&concurrentFunding.filter(r=>r.status===409).length===1,'overlapping funding requests allow only one attempt');
  const qExpired=(await action({action:'quote',recipientId:901,amount:'20',percent:0})).quote;qExpired.expiresAt=Date.now()-1000;await db.prepare('UPDATE g4_pilot_quotes SET data=? WHERE id=?').bind(JSON.stringify(qExpired),qExpired.recordId).run();await action(accept(qExpired),409);
  // This part calls the real adapter against the latest Wise API contract, with mocked upstream data.
  data=(await action({action:'check',mode:'wise-sandbox'})).snapshot;check(data.connection.profileId===17&&data.liveEnabled===false,'sandbox check success does not enable production');
  const listed=await action({action:'recipients',mode:'wise-sandbox'});check(listed.more&&listed.recipients[0].mask==='•••• 0001'&&!JSON.stringify(listed).includes('12340001'),'pagination warning and masked banking fields preserved');
  const wq=(await action({action:'quote',mode:'wise-sandbox',recipientId:901,amount:'100',percent:10})).quote;check(wq.sourceMinor===10000&&wq.targetMinor===7920&&wq.priceMinor===100,'authoritative quote amount and total price stored separately');
  const wa=accept(wq);quoteChanged=true;await action(wa,409);check(createCount===0,'changed quote cannot submit');quoteChanged=false;
  creationTimeout=true;await action(wa,502);data=await snapshot();let wt=data.transfers.find(t=>t.quote.recordId===wq.recordId);check(wt.state==='creation_unconfirmed'&&wt.providerId===null,'uncertain create saved with original request reference');
  creationTimeout=false;data=(await action({action:'retry',mode:'wise-sandbox',transferId:wt.id})).snapshot;wt=data.transfers.find(t=>t.id===wt.id);check(transferMap.size===1&&createCount===2&&wt.requestKey===wa.requestKey,'retry uses identical idempotency reference and one provider transfer');await action(wa);check(createCount===2,'confirmed duplicate does not call create again');
  amountChanged=true;data=(await action({action:'refresh',mode:'wise-sandbox',transferId:wt.id})).snapshot;check(data.transfers.find(t=>t.id===wt.id).reconciliation==='mismatch'&&data.transfers.find(t=>t.id===wt.id).observed.targetMinor===wq.targetMinor+1,'one-cent provider mismatch is saved precisely and forces review');await action({action:'fund',mode:'wise-sandbox',transferId:wt.id},409);await action({action:'hold',mode:'wise-sandbox',transferId:wt.id,held:false},409);amountChanged=false;await action({action:'refresh',mode:'wise-sandbox',transferId:wt.id});await action({action:'hold',mode:'wise-sandbox',transferId:wt.id,held:false});
  quoteChanged=true;await action({action:'fund',mode:'wise-sandbox',transferId:wt.id},409);data=await snapshot();check(fundCount===0&&!data.transfers.find(t=>t.id===wt.id).fundingStarted,'changed quote at funding time blocks the debit without recording an attempted payment');quoteChanged=false;await action({action:'refresh',mode:'wise-sandbox',transferId:wt.id});
  usdAvailable=0;await action({action:'fund',mode:'wise-sandbox',transferId:wt.id},422);data=await snapshot();check(fundCount===0&&!data.transfers.find(t=>t.id===wt.id).fundingStarted,'insufficient balance is checked before any funding mutation');usdAvailable=1000000;await action({action:'refresh',mode:'wise-sandbox',transferId:wt.id});
  fundDelayed=true;data=(await action({action:'fund',mode:'wise-sandbox',transferId:wt.id})).snapshot;check(data.transfers.find(t=>t.id===wt.id).state==='funding_unconfirmed','delayed provider state does not pretend funding succeeded');await action({action:'refresh',mode:'wise-sandbox',transferId:wt.id});await action({action:'fund',mode:'wise-sandbox',transferId:wt.id},409);check(fundCount===1,'refresh cannot allow a second funding request');
  transferMap.get(wt.providerId).status='processing';fundDelayed=false;await action({action:'refresh',mode:'wise-sandbox',transferId:wt.id});data=(await action({action:'simulate',mode:'wise-sandbox',transferId:wt.id})).snapshot;check(data.transfers.find(t=>t.id===wt.id).providerStatus==='processing','provider test transition fetched for confirmation');await action({action:'simulate',mode:'wise-sandbox',transferId:wt.id},409);check(simulateCount===1,'rapid duplicate sandbox transitions blocked');
  const rejectedQuote=(await action({action:'quote',mode:'wise-sandbox',recipientId:901,amount:'10',percent:0})).quote;data=(await action(accept(rejectedQuote))).snapshot;const rejectedTransfer=data.transfers.find(t=>t.quote.recordId===rejectedQuote.recordId);
  fundRejected=true;const rejection=await action({action:'fund',mode:'wise-sandbox',transferId:rejectedTransfer.id},422);check(/lacks permission/.test(rejection.error)&&!JSON.stringify(rejection).includes('provider-secret-private'),'HTTP-success rejected funding produces a safe reason');fundRejected=false;
  data=await snapshot();const rejectedSaved=data.transfers.find(t=>t.id===rejectedTransfer.id);check(rejectedSaved.fundingStarted&&rejectedSaved.providerStatus==='incoming_payment_waiting'&&/rejected test funding/.test(rejectedSaved.issue),'rejected funding is retained without claiming a completed transfer');
  await action({action:'refresh',mode:'wise-sandbox',transferId:rejectedTransfer.id});await action({action:'fund',mode:'wise-sandbox',transferId:rejectedTransfer.id},409);check(fundCount===2,'refresh does not authorize another debit after a rejected attempt');
  const older=Date.now()-10000,newer=Date.now()-5000;for(const [hash,state,occurred] of [['newer','funds_converted',newer],['older','incoming_payment_waiting',older]])await db.prepare('INSERT OR IGNORE INTO g4_pilot_events(event_hash,delivery_id,provider_id,provider_profile_id,state,occurred_at,received_at) VALUES(?,?,?,?,?,?,?)').bind(hash,randomUUID(),wt.providerId,17,state,occurred,Date.now()).run();
  data=await snapshot();check(data.events[0].occurredAt===newer&&data.transfers.find(t=>t.id===wt.id).providerStatus==='processing','out-of-order inbox observations do not overwrite confirmed provider state');
  const duplicate=await db.prepare('INSERT OR IGNORE INTO g4_pilot_events(event_hash,delivery_id,provider_id,provider_profile_id,state,occurred_at,received_at) VALUES(?,?,?,?,?,?,?)').bind('newer',randomUUID(),wt.providerId,17,'funds_converted',newer,Date.now()).run();check(duplicate.meta.changes===0,'same signed-body hash cannot create another inbox event');
  check((await request('/api/payment-pilot/webhook',{anonymous:true,method:'POST',body:{test:true},headers:{'X-Signature-SHA256':'AAAA'}})).status===401,'webhook rejects forged signature before storing financial observations');
  check((await db.prepare('SELECT count(*) n FROM g4_pilot_events').first()).n===2,'forged webhook added no observations');
  check(!JSON.stringify(data).includes('PRIVATE-PILOT-TOKEN')&&!JSON.stringify(data).includes('provider-secret-private'),'pilot snapshots never expose server credentials or provider error bodies');
  assert.deepEqual((await db.prepare('SELECT profile_id,balance_cents,version FROM g4_accounts ORDER BY profile_id').all()).results,opening);checks++;check((await db.prepare('SELECT count(*) n FROM g4_entries').first()).n===0,'pilot never debits or credits the G4 demo ledger');
  cookie=memberCookie;check((await request('/api/payment-pilot')).status===403,'other account cannot read founder history');cookie=ownerCookie;
  // A net conversion amount is not the quoted gross debit. Real floating-payout differences remain reviewable evidence.
  const changing=transferMap.get(wt.providerId);changing.sourceValue=99;changing.targetValue=Number((wq.targetMinor/100+.33).toFixed(2));
  data=(await action({action:'refresh',mode:'wise-sandbox',transferId:wt.id})).snapshot;let review=data.transfers.find(t=>t.id===wt.id);
  check(review.differences.length===1&&review.differences[0]==='Recipient amount or currency','net source convention does not create a false sender discrepancy');
  await action({action:'acknowledge_amounts',mode:'wise-sandbox',transferId:wt.id,observation:JSON.stringify(review.observed),accepted:false},409);
  data=(await action({action:'acknowledge_amounts',mode:'wise-sandbox',transferId:wt.id,observation:JSON.stringify(review.observed),accepted:true})).snapshot;review=data.transfers.find(t=>t.id===wt.id);
  check(review.reconciliation==='reviewed'&&!review.held&&review.quote.targetMinor===wq.targetMinor&&review.quote.sourceMinor===wq.sourceMinor,'explicit amount review preserves original quote and clears only local discrepancy hold');
  await action({action:'fund',mode:'wise-sandbox',transferId:wt.id},409);
  changing.status='funds_converted';data=(await action({action:'refresh',mode:'wise-sandbox',transferId:wt.id})).snapshot;
  check(data.transfers.find(t=>t.id===wt.id).reconciliation==='reviewed','financial evidence review survives a provider status transition');
  changing.targetValue+=.01;changing.targetValue=Number(changing.targetValue.toFixed(2));data=(await action({action:'refresh',mode:'wise-sandbox',transferId:wt.id})).snapshot;
  check(data.transfers.find(t=>t.id===wt.id).held&&data.transfers.find(t=>t.id===wt.id).reconciliation==='mismatch','a subsequent one-cent change invalidates the prior amount review');
  const founderPage=await request('/workspace');check(founderPage.status===200&&(await founderPage.text()).includes('International payments pilot'),'founder workspace renders the pilot navigation');
  console.log(`${checks} payment-pilot API checks passed (mock Wise and Supabase, isolated local D1).`);
}finally{await mf.dispose();await fetchMock.close();}
