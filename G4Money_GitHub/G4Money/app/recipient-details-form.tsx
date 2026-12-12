'use client';
import {useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {NativeSelect} from '@/components/ui/native-select';
import {countries,signature,type State} from '@/lib/model';
type Saved={state:State;revision:number;recipient:string;linkStatus:string};
export default function RecipientDetailsForm({state,onSaved,disabled=false}:{state:State;onSaved:(data:Saved)=>void;disabled?:boolean}){
 const [selected,setSelected]=useState(''),[name,setName]=useState(''),[country,setCountry]=useState('India'),[method,setMethod]=useState('Bank account'),[bankName,setBankName]=useState(''),[last4,setLast4]=useState(''),[email,setEmail]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[share,setShare]=useState('');
 const lock=useRef(false),retries=useRef(new Map<string,string>()),record=state.recipients.find(r=>r.id===selected);
 function select(id:string){setSelected(id);const r=state.recipients.find(r=>r.id===id);setName(r?.name||'');setCountry(r?.country||'India');setMethod(r?.method||'Bank account');setBankName(r?.bank?.name||'');setLast4(r?.bank?.last4||'');setEmail('');setError('');setNotice('');setShare('');}
 async function save(e:React.FormEvent){e.preventDefault();if(lock.current||disabled)return;lock.current=true;setBusy(true);setError('');setNotice('');
  const action=selected?{type:'recipientDetails',recipient:selected,bankName,accountLast4:last4,email:email.trim().toLowerCase()}:{type:'recipient',name:name.trim(),country,method,bankName,accountLast4:last4,email:email.trim().toLowerCase()},sig=signature(action),requestKey=retries.current.get(sig)||crypto.randomUUID();retries.current.set(sig,requestKey);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{const r=await fetch('/api/recipients',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,requestKey}),signal:controller.signal}),data:any=await r.json();if(!r.ok)throw Error(data.error||'The recipient could not be saved.');onSaved(data);retries.current.delete(sig);setSelected(data.recipient);setNotice(data.linkStatus==='active'?'Recipient details saved and email linked. They can sign in with that email to receive your simulated transfers.':data.linkStatus==='revoked'?'Details were saved previously, but account access is now revoked. Review Recipient accounts before restoring access.':'Recipient details saved. Existing email links remain unchanged.');if(email){const url=new URL('/login',location.origin);url.searchParams.set('mode','signup');url.searchParams.set('country',country);setShare(url.toString());}}
  catch(e){setError(e instanceof Error&&e.name==='AbortError'?'The save timed out. Retry the same details safely.':(e as Error).message);}finally{clearTimeout(timer);lock.current=false;setBusy(false);}
 }
 return <section className="card recipient-setup"><span className="eyebrow">EMAIL-LINKED SIMULATION</span><h2>Recipient & bank destination</h2><p>Save their destination details and link their sign-in email in the same step. A delivered simulation will appear in their Incoming transfers page.</p>
  <form onSubmit={save}><fieldset disabled={busy||disabled}>
   <label className="field">Recipient<NativeSelect value={selected} onChange={e=>select(e.target.value)}><option value="">Add a new recipient</option>{state.recipients.map(r=><option key={r.id} value={r.id}>{r.name} · {r.country}</option>)}</NativeSelect></label>
   <label className="field">Recipient’s name<Input required maxLength={80} value={name} disabled={!!record} onChange={e=>setName(e.target.value)} autoComplete="name"/></label>
   <div className="formgrid"><label className="field">Destination country<NativeSelect value={country} disabled={!!record} onChange={e=>setCountry(e.target.value)}>{countries.map(c=><option key={c[0]}>{c[0]}</option>)}</NativeSelect></label><label className="field">Delivery method<NativeSelect value={method} disabled={!!record} onChange={e=>{setMethod(e.target.value);setBankName('');setLast4('');}}><option>Bank account</option><option>Mobile wallet</option></NativeSelect></label></div>
   {method==='Bank account'&&<div className="formgrid"><label className="field">Bank name / test label<Input maxLength={80} value={bankName} onChange={e=>setBankName(e.target.value)} placeholder="Bank of America (example)"/><small>Optional destination label.</small></label><label className="field">Last four account digits<Input inputMode="numeric" maxLength={4} pattern="[0-9]{4}" value={last4} onChange={e=>setLast4(e.target.value.replace(/\D/g,''))} placeholder="1234"/><small>Optional. Full account numbers are not collected.</small></label></div>}
   <label className="field">Recipient’s sign-in email<Input type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="recipient@example.com" autoComplete="email"/><small>Enter this to link their account. Leave blank to save details and keep any existing link.</small></label>
   {error&&<p className="inline-error" role="alert">{error}</p>}
   <Button type="submit" disabled={!name.trim()}>{busy?'Saving…':email?'Save details & link email':'Save recipient details'}</Button>
  </fieldset></form>
  {notice&&<p className="notice" role="status">{notice}</p>}
  {share&&<div className="setup-share"><label className="field">Recipient signup link<Input readOnly value={share} onFocus={e=>e.target.select()}/></label><Button variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(share);setNotice('Signup link copied. Ask them to verify the same email you linked.');}catch{setNotice('Select and copy the signup link above.');}}}>Copy signup link</Button></div>}
  <p className="fine">Simulated bank destination only. Email links app profiles; it does not verify bank ownership, connect a bank, or send an invitation automatically.</p>
 </section>;
}
