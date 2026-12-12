'use client';
import {useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {NativeSelect} from '@/components/ui/native-select';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {countries,type State} from '@/lib/model';
type Account={id:string;recipient:string;email:string;status:string;created:string;registered:boolean};
export default function AccountLinks({state}:{state:State}){
 const [accounts,setAccounts]=useState<Account[]>([]),[recipient,setRecipient]=useState(state.recipients[0]?.id||''),[email,setEmail]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revoke,setRevoke]=useState<Account|null>(null),[share,setShare]=useState('');
 const lock=useRef(false),sequence=useRef(0);
 async function load(){const seq=++sequence.current;setLoading(true);try{const r=await fetch('/api/accounts',{cache:'no-store'}),d:any=await r.json();if(!r.ok)throw Error(d.error||'Account links could not be loaded.');if(seq===sequence.current)setAccounts(d.accounts);}finally{if(seq===sequence.current)setLoading(false);}}
 useEffect(()=>{void load().catch(e=>setError(e.message));return()=>{++sequence.current;};},[]);
 async function save(action:{type:string;recipient?:string;email?:string;id?:string}){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{const r=await fetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action)}),d:any=await r.json();if(!r.ok)throw Error(d.error||'The link could not be saved.');setNotice(action.type==='link'?'Account linked. Share the signup link below; they verify their own email to open their G4 Money workspace.':'Recipient account access revoked.');setEmail('');setRevoke(null);try{await load();}catch{setError('The change was saved, but the list could not refresh. Use Refresh links to confirm.');}}
  catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}
 }
 async function copyInvite(account?:Account){
  const url=new URL('/login',location.origin);url.searchParams.set('mode','signup');
  const country=state.recipients.find(r=>r.id===(account?.recipient||recipient))?.country;if(country)url.searchParams.set('country',country);
  // Keep the recipient's email out of shareable URLs and browser history.
  setShare(url.toString());try{await navigator.clipboard.writeText(url.toString());setNotice('Signup link copied. Ask them to use their linked email and open their workspace. No email was sent automatically.');}catch{setNotice('Copy the signup link shown below and share it with your recipient.');}
 }
 return <>
  <section className="card"><span className="eyebrow">CONNECT YOUR RECIPIENT</span><h2>Connect another G4 Money user</h2><p>Link a saved recipient to the email they will verify on G4 Money. They see only that recipient’s transfers and make their own investment decisions.</p>
   <ol className="connect-steps"><li>Save the recipient’s destination in <b>Recipients</b>.</li><li>Link their email below, then copy and share their signup link.</li><li>They create a <b>G4 Money</b> profile and verify their email. Their remittance history appears in their profile’s local currency. G4Money holds no balance.</li></ol>
   <div className="subtle">No ChatGPT login or separate site invitation is needed. Linking does not send an email. A person can receive from multiple people. Each email maps to one saved destination per sender.</div>
   {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
   <fieldset disabled={busy||loading}><form onSubmit={e=>{e.preventDefault();void save({type:'link',recipient,email});}}><div className="formgrid"><label className="field">Saved recipient<NativeSelect value={recipient} onChange={e=>setRecipient(e.target.value)}>{state.recipients.map(r=><option key={r.id} value={r.id}>{r.name} · {r.country}</option>)}</NativeSelect></label><label className="field">Recipient’s sign-in email<Input type="email" autoComplete="email" maxLength={254} required value={email} onChange={e=>setEmail(e.target.value)} placeholder="recipient@example.com"/></label></div><Button type="submit" disabled={!email.trim()||!recipient}>{busy?'Saving…':'Link email'}</Button></form></fieldset>
  </section>
  <section className="card"><div className="sectiontitle"><h2>Linked people</h2><Button variant="outline" disabled={busy||loading} onClick={()=>{setError('');void load().catch(e=>setError(e.message));}}>{loading?'Loading…':'Refresh links'}</Button></div>
   {accounts.map(a=>{const r=state.recipients.find(r=>r.id===a.recipient),currency=countries.find(c=>c[0]===r?.country)?.[1];return <div className="recipient linked-recipient" key={a.id}><div><b>{r?.name||'Recipient unavailable'}</b><small>{a.email}</small><small>{r?.country} · Destination {currency||'currency'} · History display uses their profile country</small><span className={'pill '+(a.status==='active'?'':'waiting')}>{a.status==='active'?(a.registered?'Profile created · Linked':'Linked · Awaiting signup'):'Access revoked'}</span></div><div className="actions">{a.status==='active'?<><Button variant="outline" disabled={busy} onClick={()=>void copyInvite(a)}>Copy signup link</Button><Button variant="ghost" disabled={busy} onClick={()=>setRevoke(a)}>Revoke</Button></>:<Button variant="outline" disabled={busy} onClick={()=>void save({type:'link',recipient:a.recipient,email:a.email})}>Restore</Button>}</div></div>;})}
   {!loading&&!accounts.length&&<p>No emails linked yet. Start by linking an email above.</p>}
   <div className="actions"><Button variant="outline" disabled={busy} onClick={()=>void copyInvite()}>Copy recipient signup link</Button></div>
   {share&&<label className="field">Link to share<Input readOnly value={share} onFocus={e=>e.target.select()} aria-label="Recipient signup link"/><small>They must verify the email you linked. This link alone grants no access to transfers.</small></label>}
  </section>
  <Dialog open={!!revoke} onOpenChange={v=>{if(!v&&!busy)setRevoke(null);}}><DialogContent className="g4-dialog"><DialogHeader><DialogTitle>Revoke recipient access?</DialogTitle><DialogDescription>{revoke?.email} will lose access to this recipient’s transfers and consent actions. Saved transfers and earlier decisions will remain.</DialogDescription></DialogHeader><div className="dialogactions"><Button variant="outline" disabled={busy} onClick={()=>setRevoke(null)}>Cancel</Button><Button disabled={busy} onClick={()=>void save({type:'revoke',id:revoke!.id})}>Revoke account link</Button></div></DialogContent></Dialog>
 </>;
}
