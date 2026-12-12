'use client';
import {useState} from 'react';
import {Download} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {receiptData,type ReceiptTransfer} from '@/lib/receipt';
import {downloadReceiptPdf} from '@/lib/receipt-pdf';
import type {Recipient} from '@/lib/model';
export default function ReceiptDetails({transfer,recipient}:{transfer:ReceiptTransfer;recipient?:Recipient}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');const data=receiptData(transfer,recipient);
 return <><div className="receipt-paper"><div className="receipt-masthead"><span>g4 money</span><b>SIMULATION RECEIPT</b></div><div className="receipt-intro"><small>YOUR TRANSFER, RECORDED</small><h2>{data.recipient}</h2><p>{data.destination}</p><span className="receipt-reference">{data.reference}</span><small>{new Date(data.created).toLocaleString()}</small></div><div className="receipt-status"><span>{data.payment}</span><small>{data.investmentStatus}</small></div><dl>{data.rows.map(r=><div className={r.emphasis?'receipt-total':''} key={r.label}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl><div className="receipt-notes">{data.references.map(r=><div key={r.label}><b>{r.label}</b><span>{r.value}</span></div>)}</div><p className="receipt-disclaimer">Financial simulation only. No real money, securities, reserves or blockchain tokens moved. Local amounts use illustrative FX.</p></div>{error&&<p className="inline-error" role="alert">{error}</p>}{notice&&<p className="fine" role="status">{notice}</p>}<Button className="wide" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await downloadReceiptPdf(data);setNotice('Your PDF receipt is ready. Check your browser downloads.');}catch{setError('The PDF could not be created. Please try again in an updated browser.');}finally{setBusy(false);}}}><Download size={17}/>{busy?'Preparing PDF…':'Download PDF receipt'}</Button></>;
}
