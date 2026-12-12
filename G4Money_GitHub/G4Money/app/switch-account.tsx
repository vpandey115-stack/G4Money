'use client';
import {useState} from 'react';
import {Button} from '@/components/ui/button';
export default function SwitchAccount({compact=false,disabled=false}:{compact?:boolean;disabled?:boolean}){const [busy,setBusy]=useState(false),[error,setError]=useState('');async function signOut(){setBusy(true);setError('');try{const r=await fetch('/api/auth/logout',{method:'POST'});if(!r.ok)throw Error('Could not sign out. Please try again.');window.location.replace('/login');}catch(e){setError((e as Error).message);setBusy(false);}}return <div className="switch-control"><Button variant="outline" size={compact?'sm':'default'} disabled={busy||disabled} onClick={signOut}>{busy?'Signing out…':'Use a different account'}</Button>{error&&<p className="inline-error" role="alert">{error}</p>}</div>;}
