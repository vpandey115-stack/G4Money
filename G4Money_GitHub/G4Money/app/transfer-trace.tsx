'use client';
import {useReducer} from 'react';
import {initial,money,transition,type TraceAction} from '../lib/transfer-trace';

const actions:Record<TraceAction,string>={
 review:'Review observed amount',payout:'Simulate payout sent',receipt:'Simulate recipient receipt',
 cash:'Keep all as cash',approve:'Approve a €5 allocation',change:'Simulate another amount change',
 submit:'Request simulated order',reset:'Reset scenario'
};

export default function TransferTrace(){
 const [s,dispatch]=useReducer(transition,undefined,initial);
 const reviewed=s.reviewed===s.observed;
 const allocation=s.choice==='approve'?500:0;
 const checks=[
  ['Amount review',reviewed?'Reviewed':'Needs review',reviewed?'complete':'waiting'],
  ['Payout',s.payout?'Simulated sent':'Waiting',s.payout?'complete':'waiting'],
  ['Receipt',s.receipt?'Simulated received':'Waiting',s.receipt?'complete':'waiting'],
  ['Recipient choice',s.choice==='cash'?'Cash only':s.choice==='approve'?'Approved':'Waiting',s.choice?'complete':'waiting'],
  ['Order',s.orders?'Recorded':s.choice==='cash'?'Not requested':'Waiting',s.orders?'complete':'waiting']
 ];
 const actionButtons=(keys:TraceAction[])=><div className="g4-trace-actions">{keys.map(key=>
  <button type="button" key={key} className={'g4-trace-button'+(['review','approve','submit'].includes(key)?' g4-trace-primary':'')} onClick={()=>dispatch(key)}>{actions[key]}</button>
 )}</div>;
 const facts=(items:[string,string][]) => <dl className="g4-trace-facts">{items.map(([label,value])=>
  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
 )}</dl>;
 return <div className="g4-trace">
  <style>{`
  .g4-trace{--trace-line:#b8a57e66;display:grid;gap:16px;min-width:0}
  .g4-trace .card{min-width:0}
  .g4-trace-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:14px 0 10px}
  .g4-trace-facts dt{font-size:.82rem}
  .g4-trace-facts dd{font-size:clamp(1.1rem,2.1vw,1.7rem);font-weight:750;margin:2px 0}
  .g4-trace-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
  .g4-trace-column{display:grid;gap:16px;min-width:0}
  .g4-trace-actions{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 17px}
  .g4-trace-button{background:transparent;color:inherit;border:1px solid var(--trace-line);border-radius:8px;padding:9px 12px;font:inherit;font-size:.86rem;font-weight:650;cursor:pointer;text-align:left}
  .g4-trace-primary{background:#192e43;color:#fff;border-color:#62778a}
  .g4-trace-button:hover{box-shadow:inset 0 0 0 1px #a58140}
  .g4-trace-button:focus-visible{outline:2px solid #b88b39;outline-offset:3px}
  .g4-trace-status{border-left:3px solid #b88b39;padding:8px 12px;background:#aa843318;margin:0;min-height:48px}
  .g4-trace-list,.g4-trace-log{list-style:none;padding:0;margin:10px 0}
  .g4-trace-list li{display:flex;justify-content:space-between;gap:10px;align-items:center}
  .g4-trace-list li,.g4-trace-log li{border-bottom:1px solid var(--trace-line);padding:8px 0}
  .g4-trace-log{max-height:240px;overflow:auto}
  .g4-trace-log li{font-size:.88rem}
  @media(max-width:900px){.g4-trace-grid{grid-template-columns:1fr}}
  `}</style>
  <section className="card" aria-label="Sandbox test case">
   <span className="eyebrow">CAPSTONE SIMULATION</span>
   <h2>A payout changed</h2>
   {facts([['Sender quote','$100.00'],['Original payout','€88.54'],['Observed amount',money(s.observed)]])}
   <p className="fine">The starting values come from a recorded Wise sandbox test at Currency converted. Actions here are simulated on this screen. No transfer or investment is sent to a provider.</p>
  </section>
  <div className="g4-trace-grid">
   <section className="card" aria-label="Scenario actions">
    <h2>Run the scenario</h2>
    <h3>Payment checks</h3>{actionButtons(['review','payout','receipt'])}
    <h3>Recipient decision</h3>{actionButtons(['cash','approve'])}
    <h3>Test the safeguards</h3>{actionButtons(['change','submit','reset'])}
    <p className="g4-trace-status" role="status"><strong>{s.events[0].label}:</strong> {s.events[0].message}</p>
   </section>
   <div className="g4-trace-column">
    <section className="card" aria-label="Decision checks">
     <h2>Decision checks</h2>
     <ul className="g4-trace-list">{checks.map(([name,value,tone])=><li key={name}><strong>{name}</strong><span className={'pill '+tone}>{value}</span></li>)}</ul>
     {facts([['Cash kept',s.choice?money(s.observed-allocation):'—'],['Set aside',s.choice?money(allocation):'—'],['Test orders',String(s.orders)]])}
     <p className="fine">Illustrative allocations only. The simulated order does not use money from the Wise sandbox.</p>
    </section>
    <section className="card" aria-label="Decision log">
     <h2>Decision log</h2><p className="fine">Newest first. Leaving this view or resetting clears the run.</p>
     <ol className="g4-trace-log">{s.events.map(({label,message},i)=><li key={i}><strong>{label}:</strong> {message}</li>)}</ol>
    </section>
   </div>
  </div>
 </div>;
}
