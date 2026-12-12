import {getEmailUser} from '../../email-auth';
import {marketSeries,marketConfigured} from '../../../lib/market-provider';
import {demoStocks} from '../../../lib/g4-trading';
export const dynamic='force-dynamic';
export async function GET(req:Request){const user=await getEmailUser();if(!user)return Response.json({error:'Sign in to view investment prices.'},{status:401,headers:{'Cache-Control':'private, no-store'}});const symbol=new URL(req.url).searchParams.get('symbol')||'AAPL';if(!Object.hasOwn(demoStocks,symbol))return Response.json({error:'Choose a supported stock.'},{status:400});try{return Response.json({configured:marketConfigured(),quote:await marketSeries(symbol)},{headers:{'Cache-Control':'private, no-store'}});}catch{return Response.json({error:'A verified closing price is unavailable. Try again shortly.'},{status:503,headers:{'Cache-Control':'private, no-store'}});}}
