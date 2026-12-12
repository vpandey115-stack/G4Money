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
const accountId='e08ef7df-8a88-4a76-bd89-08f2fc33c0e2';
let tokens=0,posts=0,fxCalls=0,uncertain=false,cash='50.00',fxFailure=false;
const orders=new Map();
async function outbound(req){const url=new URL(req.url);
 if(url.origin==='https://authx.sandbox.alpaca.markets'){
  assert.equal(url.pathname,'/v1/oauth2/token');assert.equal(req.method,'POST');const form=new URLSearchParams(await req.text());assert.equal(form.get('grant_type'),'client_credentials');assert.equal(form.get('client_secret'),'PRIVATE-ALPACA-SECRET');tokens++;return Response.json({token_type:'Bearer',access_token:'PRIVATE-ALPACA-TOKEN',expires_in:900});
 }
 if(url.origin==='https://broker-api.sandbox.alpaca.markets'){
  assert.equal(req.headers.get('Authorization'),'Bearer PRIVATE-ALPACA-TOKEN');const path=url.pathname;
  if(path===`/v1/trading/accounts/${accountId}/account`)return Response.json({id:accountId,status:'ACTIVE',currency:'USD',cash,buying_power:'100.00',trading_blocked:false,account_blocked:false});
  if(path===`/v1/trading/accounts/${accountId}/positions`)return Response.json([]);
  if(path==='/v1/assets/AAPL')return Response.json({symbol:'AAPL',status:'active',tradable:true,fractionable:true});
  if(path===`/v1/trading/accounts/${accountId}/orders`){
   if(req.method==='GET')return Response.json([...orders.values()]);
   const body=await req.json();posts++;assert.equal(body.side,'buy');assert.equal(body.type,'market');assert.equal(body.extended_hours,false);assert.ok(!Object.hasOwn(body,'commission'));
   const existing=[...orders.values()].find(o=>o.client_order_id===body.client_order_id);const o=existing||{id:randomUUID(),...body,status:'accepted',filled_qty:'0',filled_avg_price:null,created_at:new Date().toISOString()};orders.set(o.id,o);
   return uncertain?Response.json({secret:'PRIVATE-UPSTREAM-ERROR'},{status:503}):Response.json(o);
  }
  if(path.startsWith(`/v1/trading/accounts/${accountId}/orders/`)){const o=orders.get(path.split('/').at(-1));return o?Response.json(o):new Response('',{status:404});}
  throw Error('Unexpected broker request '+req.method+' '+path);
 }
 if(url.origin==='https://api.twelvedata.com'){
  assert.equal(url.pathname,'/exchange_rate');assert.equal(url.searchParams.get('apikey'),'PRIVATE-MARKET-KEY');fxCalls++;const symbol=url.searchParams.get('symbol');
  return fxFailure?Response.json({message:'PRIVATE-MARKET-KEY',status:'error'},{status:429}):Response.json({symbol,rate:symbol==='USD/INR'?83.123456789:.9,timestamp:Math.floor(Date.now()/1000)});
 }
 return mockFetch(req,{dispatcher:fetchMock});
}
const moduleRoot=new URL('../dist/server/',import.meta.url),modulePaths=(await readdir(moduleRoot,{recursive:true})).filter(p=>p.endsWith('.js')).sort((a,b)=>a==='index.js'?-1:b==='index.js'?1:a.localeCompare(b));
const mf=new Miniflare({modules:modulePaths.map(p=>({type:'ESModule',path:new URL(p,moduleRoot).pathname})),modulesRoot:moduleRoot.pathname,scriptPath:new URL('index.js',moduleRoot).pathname,modulesRules:[{type:'ESModule',include:['**/*.js'],fallthrough:true}],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:{DB:'g4-update14-test'},bindings:{SUPABASE_URL:'https://pilot-fixture.supabase.co',SUPABASE_PUBLISHABLE_KEY:'fixture-key',SESSION_ENCRYPTION_KEY:Buffer.alloc(32,9).toString('base64'),G4_OWNER_ACCOUNT_ID:owner.id,ALPACA_SANDBOX_CLIENT_ID:'PRIVATE-ALPACA-CLIENT',ALPACA_SANDBOX_CLIENT_SECRET:'PRIVATE-ALPACA-SECRET',ALPACA_SANDBOX_ACCOUNT_ID:accountId,TWELVEDATA_API_KEY:'PRIVATE-MARKET-KEY'},outboundService:outbound});
let checks=0,cookie='';function check(condition,message){assert.ok(condition,message);checks++;}
async function request(path,{method='GET',body,headers={},anonymous=false,raw}={}){return mf.dispatchFetch('https://g4.test'+path,{cf:{country:'US'},redirect:'manual',method,headers:{Origin:'https://g4.test',...(!anonymous&&cookie?{Cookie:cookie}:{}),...(body||raw?{'Content-Type':'application/json'}:{}),...headers},body:raw||(body?JSON.stringify(body):undefined)});}
async function action(path,body,status=200){const r=await request(path,{method:'POST',body}),d=await r.json();check(r.status===status,body.action+' -> '+r.status+': '+JSON.stringify(d));return d;}
const broker=(body,status)=>action('/api/brokerage-pilot',body,status);
const payment=(body,status)=>action('/api/payment-pilot',{mode:'fixture',...body},status);
async function signup(user){await request('/api/auth/request',{method:'POST',body:{email:user.email,mode:'signup',profile:{country:'United States'}},anonymous:true});const r=await request('/api/auth/verify',{method:'POST',anonymous:true,body:{email:user.email,code:'123456',mode:'signup',profile:{name:'Test account',country:'United States'}}});check(r.status===200,'fixture signup');return r.headers.get('Set-Cookie').split(';')[0];}
try{
 const db=await mf.getD1Database('DB');for(const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort())for(const statement of (await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8')).split(';').map(s=>s.replaceAll('--> statement-breakpoint','').trim()).filter(Boolean))await db.prepare(statement).run();
 check((await request('/api/brokerage-pilot',{anonymous:true})).status===401,'anonymous broker blocked');check((await request('/api/fx',{anonymous:true})).status===401,'anonymous FX blocked');
 const ownerCookie=await signup(owner),memberCookie=await signup(member);cookie=memberCookie;
 check((await request('/api/brokerage-pilot')).status===403,'member cannot inspect founder broker');await broker({action:'checkConnection'},403);cookie=ownerCookie;
 const originalAccounts=JSON.stringify((await db.prepare('SELECT * FROM g4_accounts ORDER BY profile_id').all()).results);
 let d=await (await request('/api/brokerage-pilot')).json();check(d.configured&&!d.lastSuccessfulCheck&&!d.snapshot,'settings alone are not a connection');
 for(let i=0;i<2;i++){d=await broker({action:'checkConnection'});check(d.snapshot.account.cash==='50.00'&&d.snapshot.account.buyingPower==='100.00','provider cash and buying power displayed separately');for(const secret of ['PRIVATE-ALPACA-CLIENT','PRIVATE-ALPACA-SECRET','PRIVATE-ALPACA-TOKEN'])check(!JSON.stringify(d).includes(secret),'no credentials in snapshot');}check(tokens===1,'short-lived token reused');
 check((await request('/api/brokerage-pilot',{method:'POST',headers:{Origin:'https://evil.test'},body:{action:'checkConnection'}})).status===403,'cross-origin broker blocked');
 await broker({action:'sell'},400);await broker({action:'deposit'},400);await broker({action:'checkConnection',url:'https://evil.test'},400);check((await request('/api/brokerage-pilot',{method:'POST',raw:'x'.repeat(4001)})).status===413,'body size bounded');
 async function remittance(){const q=(await payment({action:'quote',recipientId:903,amount:'100',percent:10})).quote;check(q.targetCurrency==='INR'&&q.notices[0].includes('fictional'),'India fixture explicitly fictional');let s=(await payment({action:'submit',quoteId:q.recordId,requestKey:randomUUID(),details:{reference:'G4 TEST'},accepted:true,terms:'G4-PAYMENT-SANDBOX-2026-10-10'})).snapshot;let t=s.transfers.find(t=>t.quote.recordId===q.recordId);await payment({action:'fund',transferId:t.id});for(let i=0;i<3;i++)s=(await payment({action:'simulate',transferId:t.id})).snapshot;return s.transfers.find(x=>x.id===t.id);}
 const t=await remittance();check(t.providerStatus==='outgoing_payment_sent','remittance leg reaches payout sent');
 const input={action:'createAllocation',transferId:t.id,amount:'10.00',symbol:'AAPL',receiptConfirmed:true,recipientConsent:true,syntheticBridgeAccepted:true};
 await broker({...input,recipientConsent:false},400);await broker({...input,amount:'10.01'},400);await broker({...input,symbol:'BTC'},400);
 d=await broker(input);let a=d.allocations.find(a=>a.transferId===t.id);check(a.state==='accepted'&&a.order.filledQty==='0'&&a.order.filledAveragePrice===null,'accepted is not filled and no invented fill price');check(posts===1,'one broker order sent');
 await broker(input);check(posts===1,'repeat request cannot duplicate order');await broker({...input,amount:'9.00'},409);
 const o=orders.get(a.providerOrderId);o.status='filled';o.filled_qty='0.05';o.filled_avg_price='200.00';o.filled_at=new Date().toISOString();
 d=await broker({action:'refreshAllocation',allocationId:a.id});a=d.allocations.find(x=>x.id===a.id);check(a.state==='filled'&&a.order.filledAveragePrice==='200.00','confirmed provider fill persisted');
 const t2=await remittance();uncertain=true;d=await broker({...input,transferId:t2.id},502);check(!JSON.stringify(d).includes('PRIVATE-UPSTREAM-ERROR'),'upstream errors redacted');uncertain=false;
 d=await (await request('/api/brokerage-pilot')).json();let pending=d.allocations.find(a=>a.transferId===t2.id);check(pending.state==='submission_unconfirmed'&&posts===2,'uncertain order attempt retained');
 await broker({...input,transferId:t2.id});check(posts===2,'uncertain submission is never resent');d=await broker({action:'refreshAllocation',allocationId:pending.id});check(d.allocations.find(a=>a.id===pending.id).state==='accepted','read-only recovery finds original client order reference');
 const t3=await remittance();cash='0.00';await broker({...input,transferId:t3.id},409);d=await (await request('/api/brokerage-pilot')).json();check(d.allocations.find(a=>a.transferId===t3.id).state==='prepared'&&posts===2,'insufficient cash fails before submission');cash='50.00';
 // Keep the application throttle independent of this long automated test run.
 await db.prepare("DELETE FROM auth_attempts WHERE bucket LIKE 'alpaca:%'").run();
 await broker({...input,transferId:t3.id});check(posts===3,'same prepared allocation can retry after preflight is fixed');
 let fx=await (await request('/api/fx')).json();check(fx.rates.length===5&&fx.rates[0].symbol==='USD/INR'&&!fx.rates[0].stale,'authenticated FX dashboard gets provider-timestamped rates');check(!JSON.stringify(fx).includes('PRIVATE-MARKET-KEY'),'FX API key server-only');const firstCalls=fxCalls;
 await request('/api/fx');check(fxCalls===firstCalls,'cached rates shared without spending more provider credits');
 const cached=await db.prepare("SELECT data FROM g4_market_cache WHERE provider='twelve-data-fx' AND symbol='USD/INR'").first();const old={...JSON.parse(cached.data),asOf:Date.now()-600000};await db.prepare("UPDATE g4_market_cache SET data=?,next_refresh=0 WHERE provider='twelve-data-fx' AND symbol='USD/INR'").bind(JSON.stringify(old)).run();fxFailure=true;
 fx=await (await request('/api/fx')).json();check(fx.rates.find(q=>q.symbol==='USD/INR').stale&&fx.errors.length>0,'failed refresh retains old rate labelled stale');check(!JSON.stringify(fx).includes('PRIVATE-MARKET-KEY'),'provider errors never leak data key');
 check(JSON.stringify((await db.prepare('SELECT * FROM g4_accounts ORDER BY profile_id').all()).results)===originalAccounts,'broker and FX never change G4 member account balances');check((await db.prepare('SELECT count(*) n FROM g4_entries').first()).n===0,'no internal ledger entries');
 const release=await (await request('/api/release')).json();check(release.release===29&&release.brokerageCandidate==='Alpaca'&&release.coinRewardsEnabled===false&&!release.walletEnabled,'release policy advertises no custody and no rewards');
 const page=await request('/workspace'),html=await page.text();check(page.status===200&&html.includes('Loading your saved workspace')&&html.includes('Alpaca sandbox')&&!html.includes('Reward history'),'founder shell renders authorized navigation while loading client workspace');
 console.log(`${checks} Update 26 API checks passed (mock Alpaca, FX and Supabase; isolated D1).`);
}finally{await mf.dispose();await fetchMock.close();}
