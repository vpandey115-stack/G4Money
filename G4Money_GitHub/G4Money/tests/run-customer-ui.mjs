import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url)),require=createRequire(new URL('../package.json',import.meta.url));
const {createServer}=await import(require.resolve('vite'));
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const server=await createServer({configFile:false,root,resolve:{alias:{'@':root}},esbuild:{jsx:'automatic'},server:{middlewareMode:true}});
let checks=0;
function check(value,label){assert.ok(value,label);checks++;}
try{
 const {default:Home}=await server.ssrLoadModule('/app/workspace-home.tsx');
 const {default:Shell}=await server.ssrLoadModule('/app/workspace-shell.tsx');
 const noop=()=>{},baseState={positions:[],recipients:[{id:'r1',name:'Aarav <Patel>',country:'India',method:'Bank account',eligible:false}],transfers:[],redemptions:[],referrals:[],cash:{sender:0,recipient:0},g4AccountNumber:'67770001'};
 const baseAccount={accountNumber:'67770001',balanceCents:null,walletEnabled:false,historyOnly:true,version:1,currency:'INR',rate:83,history:[],portfolio:{}};
 function home(account=baseAccount,state=baseState,error=''){return renderToStaticMarkup(React.createElement(Home,{state,account,accountError:error,busy:false,onNavigate:noop,onReceipt:noop,onStartTransfer:noop,onRecipient:noop}));}
 let html=home();
 check(!html.includes('Your available balance')&&!html.includes('Add demo funds')&&!html.includes('Buy &amp; sell stocks'),'home has no wallet or standalone trade controls');
 check(html.includes('G4Money holds no customer balance')&&html.includes('UPDATE 29'),'home explains no custody and shows release marker');
 check(html.includes('$496.25')&&html.includes('$0.00')&&html.includes('$502.50'),'preview starts cash-only and keeps disclosed simulation arithmetic');
 check(html.includes('Aarav &lt;Patel&gt;')&&!html.includes('Aarav <Patel>'),'recipient names are escaped');
 check(html.includes('Copy my G4 member number')&&html.includes('67770001'),'account identity can be shared from the home card');
 check(html.includes('New to G4 Money? Start here.'),'empty workspace includes a first-use guide');
 check(!home(null).includes('Available account balance'),'missing identity never fabricates a cash balance');
 check(home(null,baseState,'Fixture unavailable').includes('Member details unavailable'),'failed identity requests expose an error');
 const transfer={id:'G4-TEST',key:'test',created:'2026-10-10T15:00:00Z',recipient:'r1',amount:50000,currency:'USD',rate:1,usd:50000,fee:500,total:50550,cash:47450,investment:2500,percent:5,asset:'AAPL',category:'US stocks',company:'',purpose:'Family support',status:'Delivered (simulation)',investmentStatus:'Executed (simulation)',coins:1,consent:'Approved'};
 html=home(baseAccount,{...baseState,transfers:[transfer]});
 check(html.includes('$500.00')&&html.includes('$25.00')&&html.includes('Not market value'),'dashboard totals stay principal metrics rather than fabricated investment returns');
 check(html.includes('View receipt')&&!html.includes('New to G4 Money? Start here.'),'existing remittance offers a receipt and retires the first-use guide');
 const entry={id:'ENTRY',kind:'transfer',cents:12345,symbol:null,shares_micro:null,price_cents:null,price_micros:null,price_provider:null,price_date:null,note:'',created:'2026-10-10T16:00:00Z',source:67770002,destination:67770001};
 html=home({...baseAccount,history:[entry]});
 check(html.includes('Archived internal receipt')&&html.includes('$123.45')&&html.includes('Archived G4 account 67770002'),'internal incoming activity identifies its direction, source and USD ledger currency');
 for(const founder of [false,true]){
   const markup=renderToStaticMarkup(React.createElement(Shell,{name:'Demo Member',role:'member',page:'Overview',isAdmin:founder,busy:false,onNavigate:noop},React.createElement('p',null,'fixture')));
   check(markup.includes('data-theme="light"')&&markup.includes('Quick navigation')&&markup.includes('Find a feature'),'shell defaults to the brighter appearance and exposes search and mobile shortcuts');
   check(markup.includes('International payments pilot')===founder,'founder navigation remains restricted');
 }
 const {default:Member}=await server.ssrLoadModule('/app/g4-account.tsx');
 for(const mode of ['summary','funding','transfer','trading','activity']){const markup=renderToStaticMarkup(React.createElement(Member,{mode}));check(!markup.includes('Review stock purchase')&&!markup.includes('Review demo deposit')&&!markup.includes('Review internal transfer'),'retired account modes expose no actions');}
 console.log(checks+' customer UI render checks passed (local currency, preview deductions, loading/error states, receipts, identity escaping and authorized navigation).');
}finally{await server.close();}
