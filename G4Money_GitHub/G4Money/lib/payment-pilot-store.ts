import {sha256} from './email-security';
import {createWiseSandbox,wiseSandboxConfig,wiseSandboxConfigured} from './wise-sandbox';
import {PilotError,pilotMode,pilotUuid,pilotId,pilotAmount,scopeInput,emptyPilotScope,transferDetails,validateRequirements,transferDifferences,transferFinancialEvidence,pilotTerms,nextSimulation,caseInput,type PilotQuote,type PilotMode,type PilotRecipient,type PilotProviderTransfer,type PilotSnapshot,type PilotTransferView} from './payment-pilot';

const fixtureRecipients:PilotRecipient[]=[{id:901,profileId:1,name:'Test recipient London',currency:'GBP',country:'GB',mask:'Fixture • 0001'},{id:902,profileId:1,name:'Test recipient Paris',currency:'EUR',country:'FR',mask:'Fixture • 0002'},{id:903,profileId:1,name:'Synthetic recipient India',currency:'INR',country:'IN',mask:'Fixture • 0003'}];
type Row={fixture_id:number;id:string;owner:string;mode:PilotMode;quote_id:string;request_key:string;signature:string;details:string;provider_id:number|null;provider_profile_id:number;state:string;provider_status:string|null;observation:string|null;held:number;reconciliation:PilotTransferView['reconciliation'];differences:string;last_checked:number|null;funding_requested_at:number|null;lease_until:number;lease_token:string|null;last_simulation:string|null;next_simulation_at:number;issue:string|null;created:number;updated:number};
type QuoteRow={id:string;owner:string;mode:PilotMode;data:string};
const now=()=>Date.now();
const knownStates=new Set(['incoming_payment_waiting','incoming_payment_initiated','processing','funds_converted','outgoing_payment_sent','bounced_back','funds_refunded','cancelled','charged_back','waiting_recipient_input']);
function assertQuoteUnchanged(q:PilotQuote,fresh:PilotQuote){
  if(fresh.id!==q.id||fresh.sourceMinor!==q.sourceMinor||fresh.targetMinor!==q.targetMinor||fresh.priceMinor!==q.priceMinor||fresh.rate!==q.rate||fresh.rateType!==q.rateType)throw new PilotError('The provider quote changed. Request and review a new quote. Keep any existing transfer flagged for review.',409);
}

export function createPaymentPilot(db:D1Database,owner:string,values:Record<string,unknown>,request:typeof fetch=fetch){
  function audit(kind:string,entity:string){return db.prepare('INSERT INTO g4_pilot_audit(owner,kind,entity,created) VALUES(?,?,?,?)').bind(owner,kind,entity,now());}
  async function rateLimit(){const bucket='pilot:'+owner+':'+Math.floor(now()/60000);const row=await db.prepare('INSERT INTO auth_attempts(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(bucket,now()+60000).first<{attempts:number}>();if(!row||row.attempts>90)throw new PilotError('Too many pilot actions. Wait a minute before retrying.',429);}
  function provider(q?:PilotQuote){const config=wiseSandboxConfig(values);if(q&&q.profileId!==config.profileId)throw new PilotError('This saved record belongs to a different Wise sandbox profile.',409);return createWiseSandbox(config,request);}
  async function quoteRow(id:unknown){const row=await db.prepare('SELECT * FROM g4_pilot_quotes WHERE id=? AND owner=?').bind(pilotUuid(id),owner).first<QuoteRow>();if(!row)throw new PilotError('This quote is unavailable in your pilot.',404);return {row,q:{...JSON.parse(row.data),recordId:row.id} as PilotQuote};}
  async function transferRow(id:unknown){const row=await db.prepare('SELECT rowid fixture_id,* FROM g4_pilot_transfers WHERE id=? AND owner=?').bind(pilotUuid(id),owner).first<Row>();if(!row)throw new PilotError('This transfer is unavailable in your pilot.',404);return row;}
  async function claim(row:Row,allowHeld=false){const token=crypto.randomUUID(),time=now();const result=await db.prepare('UPDATE g4_pilot_transfers SET lease_until=?,lease_token=? WHERE id=? AND owner=? AND lease_until<=? AND updated=? AND state=? AND provider_status IS ?'+(allowHeld?'':' AND held=0')).bind(time+30000,token,row.id,owner,time,row.updated,row.state,row.provider_status).run();if(!result.meta.changes)throw new PilotError('This record changed or another request is still running. Refresh before retrying.',409);return token;}
  async function release(row:Row,token:string,state:string,message:string){await db.batch([db.prepare('UPDATE g4_pilot_transfers SET lease_until=0,lease_token=NULL,state=?,issue=?,updated=? WHERE id=? AND owner=? AND lease_token=?').bind(state,message,now(),row.id,owner,token),audit('Request needs review',row.id)]);}
  function fixtureTransfer(row:Row,q:PilotQuote,status=row.provider_status||'incoming_payment_waiting'):PilotProviderTransfer{return {id:row.provider_id||row.fixture_id,quoteId:q.id,transactionId:row.request_key,recipientId:q.recipient.id,status,sourceCurrency:q.sourceCurrency,targetCurrency:q.targetCurrency,sourceMinor:q.sourceMinor,targetMinor:q.targetMinor,hasIssues:false};}
  async function applyTransfer(row:Row,q:PilotQuote,t:PilotProviderTransfer,token:string,kind:string,extra?:{lastSimulation:string|null;nextSimulationAt:number}){
    if(row.provider_id!==null&&row.provider_id!==t.id)throw new PilotError('The provider returned a different transfer reference.',502,true);
    const differences=transferDifferences(q,t,row.request_key);
    const review=await db.prepare('SELECT observation FROM g4_pilot_amount_reviews WHERE owner=? AND transfer_id=?').bind(owner,row.id).first<{observation:string}>();
    const reviewed=!!differences.length&&review?.observation===transferFinancialEvidence(t);
    const held=!!row.held||!!differences.length&&!reviewed||t.hasIssues||!knownStates.has(t.status);
    const fundingPending=t.status==='incoming_payment_waiting'&&row.funding_requested_at!==null;
    const result=await db.batch([db.prepare('UPDATE g4_pilot_transfers SET provider_id=?,provider_status=?,observation=?,state=?,reconciliation=?,differences=?,held=?,last_checked=?,lease_until=0,lease_token=NULL,issue=?,last_simulation=?,next_simulation_at=?,updated=? WHERE id=? AND owner=? AND lease_token=?').bind(t.id,t.status,JSON.stringify(t),held?'review_required':fundingPending?'funding_unconfirmed':'submitted',differences.length?(reviewed?'reviewed':'mismatch'):'matched',JSON.stringify(differences),held?1:0,now(),differences.length&&!reviewed?'Provider references or amounts differ from the accepted quote.':t.hasIssues?'The provider reports an active issue.':!knownStates.has(t.status)?'The provider returned a state requiring review.':fundingPending?'Funding was requested; refresh or review with the provider. Do not submit it twice.':null,extra?.lastSimulation??row.last_simulation,extra?.nextSimulationAt??row.next_simulation_at,now(),row.id,owner,token),audit(kind,row.id)]);
    if(!result[0].meta.changes)throw new PilotError('The request lease changed. Refresh this saved record.',409,true);
  }
  async function snapshot():Promise<PilotSnapshot>{
    const [settings,quotes,transfers,cases,audits,events]=await Promise.all([
      db.prepare('SELECT data,version FROM g4_pilot_settings WHERE owner=?').bind(owner).first<{data:string;version:number}>(),
      db.prepare('SELECT id,data FROM g4_pilot_quotes WHERE owner=? ORDER BY created DESC LIMIT 15').bind(owner).all<{id:string;data:string}>(),
      db.prepare('SELECT t.*,q.data quote_data FROM g4_pilot_transfers t JOIN g4_pilot_quotes q ON q.id=t.quote_id WHERE t.owner=? ORDER BY t.created DESC LIMIT 50').bind(owner).all<Row&{quote_data:string}>(),
      db.prepare('SELECT * FROM g4_pilot_cases WHERE owner=? ORDER BY created DESC LIMIT 50').bind(owner).all<any>(),
      db.prepare('SELECT kind,entity,created FROM g4_pilot_audit WHERE owner=? ORDER BY sequence DESC LIMIT 30').bind(owner).all<{kind:string;entity:string;created:number}>(),
      db.prepare("SELECT e.provider_id,e.state,e.occurred_at,e.received_at FROM g4_pilot_events e JOIN g4_pilot_transfers t ON t.provider_id=e.provider_id AND t.provider_profile_id=e.provider_profile_id AND t.mode='wise-sandbox' WHERE t.owner=? ORDER BY e.occurred_at DESC LIMIT 30").bind(owner).all<any>(),
    ]);
    let connection: PilotSnapshot['connection']=null;
    if(wiseSandboxConfigured(values)){const config=wiseSandboxConfig(values),fingerprint=await sha256(config.token+':'+config.profileId);const check=await db.prepare('SELECT checked_at,profile_id FROM g4_pilot_checks WHERE owner=? AND fingerprint=?').bind(owner,fingerprint).first<{checked_at:number;profile_id:number}>();if(check)connection={checkedAt:check.checked_at,profileId:check.profile_id};}
    return {scope:settings?JSON.parse(settings.data):emptyPilotScope(),version:settings?.version||0,configured:wiseSandboxConfigured(values),connection,quotes:quotes.results.map(r=>({...JSON.parse(r.data),recordId:r.id})),transfers:transfers.results.map(r=>({id:r.id,mode:r.mode,quote:{...JSON.parse(r.quote_data),recordId:r.quote_id},requestKey:r.request_key,providerId:r.provider_id,state:r.state,providerStatus:r.provider_status,observed:r.observation?JSON.parse(r.observation):null,held:!!r.held,reconciliation:r.reconciliation,differences:JSON.parse(r.differences),lastChecked:r.last_checked,fundingStarted:r.funding_requested_at!==null,created:r.created,updated:r.updated,lastSimulation:r.last_simulation,nextSimulationAt:r.next_simulation_at,issue:r.issue})),cases:cases.results.map(r=>({id:r.id,transferId:r.transfer_id,kind:r.kind,note:r.note,status:r.status,resolution:r.resolution,created:r.created,updated:r.updated})),events:events.results.map(r=>({providerId:r.provider_id,state:r.state,occurredAt:r.occurred_at,receivedAt:r.received_at})),audit:audits.results,liveEnabled:false};
  }
  async function execute(body:any){
    await rateLimit();
    if(body?.action==='save_scope'){
      const scope=scopeInput(body.scope);if(!Number.isSafeInteger(body.version)||body.version<0)throw new PilotError('Reload the checklist before saving.');
      const result=await db.batch([db.prepare('INSERT INTO g4_pilot_settings(owner,data,version,updated) SELECT ?,?,1,? WHERE ?=0 OR EXISTS(SELECT 1 FROM g4_pilot_settings WHERE owner=?) ON CONFLICT(owner) DO UPDATE SET data=excluded.data,version=g4_pilot_settings.version+1,updated=excluded.updated WHERE g4_pilot_settings.version=?').bind(owner,JSON.stringify(scope),now(),body.version,owner,body.version),audit('Checklist save attempted',owner)]);
      if(!result[0].meta.changes)throw new PilotError('The checklist changed in another window. Reload before saving.',409);return {snapshot:await snapshot()};
    }
    const mode=pilotMode(body?.mode);
    if(body.action==='check'){
      if(mode==='fixture')return {fixture:true,snapshot:await snapshot()};
      const config=wiseSandboxConfig(values);await provider().check();const fingerprint=await sha256(config.token+':'+config.profileId);
      await db.batch([db.prepare('INSERT INTO g4_pilot_checks(owner,fingerprint,profile_id,checked_at) VALUES(?,?,?,?) ON CONFLICT(owner,fingerprint) DO UPDATE SET checked_at=excluded.checked_at').bind(owner,fingerprint,config.profileId,now()),audit('Wise sandbox connection checked',String(config.profileId))]);return {snapshot:await snapshot()};
    }
    if(body.action==='recipients'){if(mode==='fixture')return {recipients:fixtureRecipients,more:false};const result=await provider().recipients();return {recipients:result.items,more:result.more};}
    if(body.action==='quote'){
      const amount=pilotAmount(body.amount),recipientId=pilotId(body.recipientId);if(![0,2,5,10].includes(body.percent))throw new PilotError('Choose a proposed allocation from the available options.');
      let q:PilotQuote;
      if(mode==='fixture'){
        const recipient=fixtureRecipients.find(r=>r.id===recipientId);if(!recipient)throw new PilotError('Choose a local test recipient.');const rate=recipient.currency==='INR'?8300:recipient.currency==='GBP'?80:90,priceMinor=35+Math.round(amount*.005);
        q={id:crypto.randomUUID(),mode,profileId:1,recipient,sourceCurrency:'USD',targetCurrency:recipient.currency,sourceMinor:amount,targetMinor:Math.round((amount-priceMinor)*rate/100),priceMinor,rate:String(rate/100),rateType:'TEST FIXTURE',createdAt:now(),expiresAt:now()+15*60000,notices:['Fixed fictional price and fee. This is not a Wise quote or a market rate.'],percent:body.percent,requirements:[{key:'reference',label:'Test reference',required:true,minLength:1,maxLength:10,pattern:null,options:[]}]};
      }else{const p=provider();await p.check();const recipient=await p.recipient(recipientId);if(!['GBP','EUR','INR'].includes(recipient.currency))throw new PilotError('Use a GBP, EUR or INR bank recipient for this test.');q=await p.quote({sourceMinor:amount,recipient,percent:body.percent});q.requirements=await p.requirements(q,{reference:'G4 TEST'});}
      q.recordId=crypto.randomUUID();await db.batch([db.prepare('INSERT INTO g4_pilot_quotes(id,owner,mode,provider_quote_id,data,created) VALUES(?,?,?,?,?,?)').bind(q.recordId,owner,mode,q.id,JSON.stringify(q),now()),audit('Quote saved',q.recordId)]);return {quote:q,snapshot:await snapshot()};
    }
    if(body.action==='requirements'){
      const {q}=await quoteRow(body.quoteId);if(q.mode!==mode)throw new PilotError('Use the quote’s original test mode.');const details=transferDetails(body.details),requirements=mode==='fixture'?q.requirements:await provider(q).requirements(q,details);return {requirements};
    }
    if(body.action==='submit'||body.action==='retry'){
      let row:Row|null=null,q:PilotQuote,details:Record<string,string>,key:string;
      if(body.action==='retry'){row=await transferRow(body.transferId);if(row.mode!==mode)throw new PilotError('Use the transfer’s original test mode.');if(row.provider_id!==null)return {snapshot:await snapshot()};q=(await quoteRow(row.quote_id)).q;details=JSON.parse(row.details);key=row.request_key;}
      else{
        key=pilotUuid(body.requestKey);const record=await quoteRow(body.quoteId);q=record.q;if(q.mode!==mode)throw new PilotError('Use the quote’s original test mode.');details=transferDetails(body.details);
        if(body.terms!==pilotTerms||body.accepted!==true)throw new PilotError('Review and accept the saved sandbox quote first.');
        const signature=await sha256(JSON.stringify([q.recordId,mode,Object.keys(details).sort().map(k=>[k,details[k]]),pilotTerms]));
        row=await db.prepare('SELECT rowid fixture_id,* FROM g4_pilot_transfers WHERE owner=? AND request_key=?').bind(owner,key).first<Row>();
        if(row){if(row.signature!==signature)throw new PilotError('This request reference was already used for different details.',409);if(row.provider_id!==null)return {snapshot:await snapshot()};}
        else{
          if(q.expiresAt<=now())throw new PilotError('The quote expired. Request and review a new quote.',409);
          if(mode==='wise-sandbox'){const p=provider(q),fresh=await p.checkQuote(q);assertQuoteUnchanged(q,fresh);await p.recipient(q.recipient.id);validateRequirements(await p.requirements(q,details),details);}else validateRequirements(q.requirements,details);
          const id=crypto.randomUUID(),time=now();await db.prepare("INSERT OR IGNORE INTO g4_pilot_transfers(id,owner,mode,quote_id,request_key,signature,details,terms,consent_at,provider_profile_id,state,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,'creating',?,?)").bind(id,owner,mode,q.recordId,key,signature,JSON.stringify(details),pilotTerms,time,q.profileId,time,time).run();
          row=await db.prepare('SELECT rowid fixture_id,* FROM g4_pilot_transfers WHERE owner=? AND request_key=?').bind(owner,key).first<Row>();if(!row)throw new PilotError('This quote was already submitted. Open its saved transfer record.',409);if(row.signature!==signature)throw new PilotError('This request reference was used for different details.',409);
        }
      }
      if(!row)throw new PilotError('The saved transfer is unavailable.',404);if(row.held)throw new PilotError('This transfer is flagged for review.',409);const token=await claim(row);
      try{const t=mode==='fixture'?fixtureTransfer(row,q):await provider(q).create(q,key,details);await applyTransfer(row,q,t,token,'Transfer submission confirmed');}
      catch(e){await release(row,token,'creation_unconfirmed','The create request needs confirmation. Retry this saved record with its original reference.');throw e;}
      return {snapshot:await snapshot()};
    }
    if(body.action==='acknowledge_amounts'){
      const row=await transferRow(body.transferId),q=(await quoteRow(row.quote_id)).q;
      if(row.mode!==mode||body.accepted!==true||body.observation!==row.observation||!row.observation)throw new PilotError('Refresh and explicitly review the current provider amounts.',409);
      const t=JSON.parse(row.observation) as PilotProviderTransfer,diffs=transferDifferences(q,t,row.request_key);
      if(!diffs.length||diffs.some(d=>!['Sender amount or currency','Recipient amount or currency'].includes(d))||t.sourceCurrency!==q.sourceCurrency||t.targetCurrency!==q.targetCurrency||t.hasIssues||!['processing','funds_converted','outgoing_payment_sent'].includes(t.status))throw new PilotError('Only an already-processing test transfer with matching references and currencies can receive an amount review.',409);
      const token=await claim(row,true);
      try{
        const fresh=mode==='wise-sandbox'?await provider(q).transfer(t.id):t;
        if(JSON.stringify(fresh)!==row.observation)throw new PilotError('Provider details changed during review. Refresh before acknowledging.',409);
        await db.batch([
          db.prepare('INSERT INTO g4_pilot_amount_reviews(owner,transfer_id,observation,reviewed_at) VALUES(?,?,?,?) ON CONFLICT(owner,transfer_id) DO UPDATE SET observation=excluded.observation,reviewed_at=excluded.reviewed_at').bind(owner,row.id,transferFinancialEvidence(t),now()),
          db.prepare("UPDATE g4_pilot_transfers SET held=0,state='submitted',reconciliation='reviewed',issue=NULL,lease_until=0,lease_token=NULL,updated=? WHERE id=? AND owner=? AND lease_token=?").bind(now(),row.id,owner,token),
          audit('Founder acknowledged observed test amounts; original quote preserved',row.id)
        ]);
      }catch(e){await release(row,token,'review_required','Amount review was not confirmed. Refresh the provider record.');throw e;}
      return {snapshot:await snapshot()};
    }
    if(['refresh','fund','simulate','cancel','hold'].includes(body.action)){
      const row=await transferRow(body.transferId),q=(await quoteRow(row.quote_id)).q;if(row.mode!==mode)throw new PilotError('Use the transfer’s original test mode.');
      if(body.action==='hold'){
        if(typeof body.held!=='boolean')throw new PilotError('Choose the review flag state.');if(!body.held&&(row.reconciliation==='mismatch'||row.issue))throw new PilotError('Confirm the provider record and resolve discrepancies before removing the review flag.',409);
        const result=await db.batch([db.prepare('UPDATE g4_pilot_transfers SET held=?,state=?,updated=? WHERE id=? AND owner=? AND lease_until<=? AND updated=? AND reconciliation=? AND issue IS ? AND held=?').bind(body.held?1:0,body.held?'review_required':row.provider_id?'submitted':'creating',now(),row.id,owner,now(),row.updated,row.reconciliation,row.issue,row.held),audit(body.held?'Local review flag added':'Local review flag removed',row.id)]);if(!result[0].meta.changes)throw new PilotError('Wait for the active request before changing review flags.',409);return {snapshot:await snapshot()};
      }
      if(row.provider_id===null)throw new PilotError('Confirm the original create request before taking another action.',409);
      if(body.action==='fund'&&(row.reconciliation!=='matched'||!!row.issue||row.funding_requested_at!==null||row.provider_status!=='incoming_payment_waiting'||row.state!=='submitted'))throw new PilotError('Test funding has already started or the transfer needs review. Refresh its provider state.',409);
      if(body.action==='simulate'&&(row.state!=='submitted'||!!row.issue||row.next_simulation_at>now()||row.provider_status==='incoming_payment_waiting'||row.provider_status==='cancelled'||row.provider_status==='funds_refunded'||row.provider_status==='charged_back'))throw new PilotError('Fund this test transfer first, or wait for the last sandbox transition and refresh.',409);
      if(body.action==='cancel'&&!['incoming_payment_waiting','incoming_payment_initiated','processing','funds_converted','waiting_recipient_input'].includes(row.provider_status||''))throw new PilotError('This payout is no longer cancellable here. Use a review case for returned funds.',409);
      const token=await claim(row,body.action==='refresh'||body.action==='cancel');let mutationConfirmed=false;
      try{
        const p=mode==='wise-sandbox'?provider(q):null;let t:PilotProviderTransfer;
        if(body.action==='fund'){
          let balanceId:number|null=null;
          if(p){if(q.expiresAt<=now())throw new PilotError('The accepted quote expired. Request and review a new quote; keep this saved transfer for review.',409);assertQuoteUnchanged(q,await p.checkQuote(q));balanceId=(await p.fundingBalance(q.sourceMinor)).id;}
          const mark=await db.prepare('UPDATE g4_pilot_transfers SET funding_requested_at=? WHERE id=? AND owner=? AND lease_token=? AND funding_requested_at IS NULL').bind(now(),row.id,owner,token).run();if(!mark.meta.changes)throw new PilotError('Funding was already requested.',409);row.funding_requested_at=now();
          if(p)await p.fund(row.provider_id,balanceId!);mutationConfirmed=true;t=p?await p.transfer(row.provider_id):fixtureTransfer(row,q,'processing');await applyTransfer(row,q,t,token,'Test funding completed; transfer state checked');
        }else if(body.action==='simulate'){
          const state=nextSimulation(row.last_simulation);if(!state)throw new PilotError('This rehearsal has no further automatic state.',409);
          if(p&&row.last_simulation&&row.provider_status!==row.last_simulation)throw new PilotError('The previous sandbox state is still pending. Refresh before advancing.',409);
          if(p)await p.simulate(row.provider_id,state);mutationConfirmed=true;t=p?await p.transfer(row.provider_id):fixtureTransfer(row,q,state);await applyTransfer(row,q,t,token,'Sandbox state requested',{lastSimulation:state,nextSimulationAt:p?now()+6000:0});
        }else if(body.action==='cancel'){
          if(p)await p.cancel(row.provider_id);mutationConfirmed=true;t=p?await p.transfer(row.provider_id):fixtureTransfer(row,q,'cancelled');await applyTransfer(row,q,t,token,'Cancellation requested');
        }else{t=p?await p.transfer(row.provider_id):fixtureTransfer(row,q);await applyTransfer(row,q,t,token,'Provider amounts compared');if(p)await db.prepare('UPDATE g4_pilot_events SET processed=1 WHERE provider_id=? AND provider_profile_id=? AND occurred_at<=?').bind(row.provider_id,q.profileId,now()).run();}
      }catch(e){const uncertain=mutationConfirmed||e instanceof PilotError&&e.uncertain;await release(row,token,body.action==='fund'&&row.funding_requested_at!==null?'funding_unconfirmed':body.action!=='refresh'&&uncertain?'action_unconfirmed':row.state,uncertain?'The provider action needs confirmation. Refresh this saved record before continuing.':e instanceof PilotError?e.message:'The provider request could not be completed.');throw e;}
      return {snapshot:await snapshot()};
    }
    if(body.action==='case'){
      const row=await transferRow(body.transferId);if(row.mode!==mode)throw new PilotError('Use the transfer’s original test mode.');const data=caseInput(body),key=pilotUuid(body.requestKey),signature=await sha256(JSON.stringify([row.id,data]));
      await db.prepare('INSERT OR IGNORE INTO g4_pilot_cases(id,owner,transfer_id,request_key,signature,kind,note,created,updated) VALUES(?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),owner,row.id,key,signature,data.kind,data.note,now(),now()).run();const saved=await db.prepare('SELECT signature FROM g4_pilot_cases WHERE owner=? AND request_key=?').bind(owner,key).first<{signature:string}>();if(saved?.signature!==signature)throw new PilotError('This case reference was already used for different details.',409);await audit('Internal test case recorded',row.id).run();return {snapshot:await snapshot()};
    }
    if(body.action==='resolve_case'){
      if(!['reviewing','resolved'].includes(body.status)||typeof body.resolution!=='string'||body.resolution.length>1200||body.status==='resolved'&&!body.resolution.trim())throw new PilotError('Add the internal case resolution.');const result=await db.batch([db.prepare('UPDATE g4_pilot_cases SET status=?,resolution=?,updated=? WHERE id=? AND owner=?').bind(body.status,body.resolution.trim(),now(),pilotUuid(body.caseId),owner),audit('Internal case updated',pilotUuid(body.caseId))]);if(!result[0].meta.changes)throw new PilotError('This case is unavailable.',404);return {snapshot:await snapshot()};
    }
    throw new PilotError('This pilot action is unavailable.');
  }
  return {snapshot,execute};
}
