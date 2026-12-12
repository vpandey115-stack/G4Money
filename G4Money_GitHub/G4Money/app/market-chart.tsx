'use client';
import {useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {NativeSelect} from '@/components/ui/native-select';
const markets:Record<string,string>={AAPL:'NASDAQ:AAPL',MSFT:'NASDAQ:MSFT',NVDA:'NASDAQ:NVDA',AMZN:'NASDAQ:AMZN',GOOGL:'NASDAQ:GOOGL',KO:'NYSE:KO',WMT:'NASDAQ:WMT',PEP:'NASDAQ:PEP',HD:'NYSE:HD',PG:'NYSE:PG',PPG:'NYSE:PPG',BTC:'COINBASE:BTCUSD',ETH:'COINBASE:ETHUSD',SOL:'COINBASE:SOLUSD'};
export default function MarketChart({assetValue,onAssetChange,stocksOnly=true}:{assetValue?:string;onAssetChange?:(asset:string)=>void;stocksOnly?:boolean}){
 const [selectedAsset,setSelectedAsset]=useState('AAPL'),[interval,setInterval]=useState('D'),[attempt,setAttempt]=useState(0),[status,setStatus]=useState('Loading chart…');
 const candidate=assetValue||selectedAsset,asset=Object.hasOwn(markets,candidate)&&(!stocksOnly||!['BTC','ETH','SOL'].includes(candidate))?candidate:'AAPL',setAsset=(value:string)=>{setSelectedAsset(value);onAssetChange?.(value);};
 const host=useRef<HTMLDivElement>(null),symbol=markets[asset];
 const url='https://www.tradingview.com/symbols/'+symbol.replace(':','-')+'/';
 useEffect(()=>{
  const container=host.current;if(!container)return;
  let active=true;setStatus('Loading chart…');container.replaceChildren();
  const widget=document.createElement('div');widget.className='tradingview-widget-container__widget';widget.style.height='100%';widget.style.width='100%';container.appendChild(widget);
  const seen=new Set<HTMLIFrameElement>();
  let frameLoaded=false;
  const loaded=()=>{frameLoaded=true;if(active)setStatus('Chart frame loaded. Confirm prices and provider timestamps are visible; if blank, open the provider chart.');};
  const observer=new MutationObserver(()=>container.querySelectorAll('iframe').forEach(frame=>{if(seen.has(frame))return;seen.add(frame);frame.title=asset+' market price chart by TradingView';frame.addEventListener('load',loaded);}));
  observer.observe(container,{childList:true,subtree:true});
  const script=document.createElement('script');script.src='https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';script.async=true;script.type='text/javascript';
  script.textContent=JSON.stringify({autosize:true,symbol,interval,timezone:'exchange',theme:'dark',style:'1',locale:'en',withdateranges:true,hide_side_toolbar:false,allow_symbol_change:false,save_image:false,calendar:false,support_host:'https://www.tradingview.com'});
  script.onerror=()=>{if(active)setStatus('Chart could not load. Retry or open the provider chart below.');};container.appendChild(script);
  const timer=setTimeout(()=>{if(active)setStatus(frameLoaded?'If the embedded chart is blank or delayed, use Open full chart. Provider data availability is separate from G4Money.':'The embedded chart has not confirmed loading. Retry or use Open full chart.');},18000);
  return()=>{active=false;clearTimeout(timer);observer.disconnect();seen.forEach(frame=>frame.removeEventListener('load',loaded));script.onerror=null;container.replaceChildren();};
 },[asset,symbol,interval,attempt]);
 return <section className="card market-card"><span className="eyebrow">MARKET RESEARCH · TRADINGVIEW</span><h2>Explore stock prices</h2><p>Choose an asset, zoom into the chart or change the time interval. Check the provider timestamp and market status. Stock data may be delayed; prices do not change when the market is closed.</p><div className="chartcontrols"><label>Asset <NativeSelect aria-label="Market chart asset" value={asset} onChange={e=>setAsset(e.target.value)}>{Object.keys(markets).filter(a=>!stocksOnly||!['BTC','ETH','SOL'].includes(a)).map(a=><option key={a} value={a}>{a}{['BTC','ETH','SOL'].includes(a)?' · USD':''}</option>)}</NativeSelect></label><label>Candle interval <NativeSelect aria-label="Market chart candle interval" value={interval} onChange={e=>setInterval(e.target.value)}><option value="15">15 minutes</option><option value="60">1 hour</option><option value="D">1 day</option><option value="W">1 week</option></NativeSelect></label><Button variant="outline" onClick={()=>setAttempt(v=>v+1)}>Reload chart</Button><a href={url} target="_blank" rel="noopener noreferrer" className="underline">Open full chart</a></div><div className="tradingview-widget-container market-widget"><div ref={host} className="market-embed"/><div className="tradingview-widget-copyright"><a href={url} rel="noopener nofollow" target="_blank"><span className="blue-text">{asset} chart</span></a><span className="trademark"> by TradingView</span></div></div><p className="fine" role="status">{status}</p><p className="fine">These are external market prices, separate from saved remittance investment simulations. No live trades are placed. Charts are for research. Standalone stock purchases and sales are unavailable.</p></section>;
}
