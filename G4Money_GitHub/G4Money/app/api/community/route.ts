import {env} from 'cloudflare:workers';
import {getEmailUser} from '../../email-auth';
import {requireOrigin,sha256} from '../../../lib/email-security';
import {emptyBoard,dropDisc,friendPair} from '../../../lib/connect-four';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
class CommunityError extends Error{constructor(message:string,public status=400){super(message);}}
async function snapshot(id:string){
 const db=env.DB!;
 const friends=await db.prepare(`SELECT f.member_a,f.member_b,f.requester,f.status,p.id,p.name,a.account_number FROM g4_friends f JOIN profiles p ON p.id=CASE WHEN f.member_a=? THEN f.member_b ELSE f.member_a END JOIN g4_accounts a ON a.profile_id=p.id WHERE (f.member_a=? OR f.member_b=?) AND f.status IN ('pending','accepted') ORDER BY f.updated DESC LIMIT 100`).bind(id,id,id).all<any>();
 const games=await db.prepare(`SELECT g.*,p.name AS opponent_name FROM g4_games g JOIN profiles p ON p.id=CASE WHEN g.member_a=? THEN g.member_b ELSE g.member_a END WHERE (g.member_a=? OR g.member_b=?) ORDER BY g.updated DESC LIMIT 50`).bind(id,id,id).all<any>();
 return {me:id,friends:friends.results.map(f=>({id:f.id,name:f.name,accountNumber:String(f.account_number),status:f.status,incoming:f.requester!==id})),games:games.results.map(g=>({id:g.id,opponent:g.member_a===id?g.member_b:g.member_a,opponentName:g.opponent_name,status:g.status,incoming:g.challenger!==id,board:JSON.parse(g.board),turn:g.turn,winner:g.winner,version:g.version,myDisc:g.challenger===id?1:2,updated:g.updated}))};
}
export async function GET(){try{const u=await getEmailUser();if(!u)return reply({error:'Sign in to open Community.'},401);return reply(await snapshot(u.profileId));}catch{return reply({error:'Community is unavailable. Retry after the update migration is applied.'},503);}}
export async function POST(req:Request){try{
 try{requireOrigin(req);}catch{throw new CommunityError('Use your G4 Money workspace.',403);}
 const u=await getEmailUser();if(!u)return reply({error:'Sign in to use Community.'},401);
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw new CommunityError('JSON required.',415);
 const raw=await req.text();if(raw.length>1500)throw new CommunityError('Request too large.',413);
 let b:any;try{b=JSON.parse(raw);}catch{throw new CommunityError('Invalid request.');}
 const me=u.profileId,db=env.DB!,now=new Date().toISOString();
 const bucket='community:'+await sha256(me)+':'+Math.floor(Date.now()/60000);
 const rate=await db.prepare('INSERT INTO auth_attempts(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(bucket,Date.now()+60000).first<any>();if(rate.attempts>30)throw new CommunityError('Too many actions. Wait a minute and retry.',429);
 if(b.type==='requestFriend'){
  const target=typeof b.target==='string'?b.target.trim():'';
  if(!target||target.length>254)throw new CommunityError('Enter a G4 Money account number or email.');
  const person=await (/^\d{8}$/.test(target)?db.prepare('SELECT profile_id AS id FROM g4_accounts WHERE account_number=?').bind(Number(target)):db.prepare('SELECT p.id FROM profiles p JOIN g4_accounts a ON a.profile_id=p.id WHERE p.email=?').bind(target.toLowerCase())).first<any>();
  if(!person||person.id===me)throw new CommunityError('No request sent. Check the account number or email and choose another member.');
  const [a,c]=friendPair(me,person.id),existing=await db.prepare('SELECT * FROM g4_friends WHERE member_a=? AND member_b=?').bind(a,c).first<any>();
  if(existing?.status==='blocked')throw new CommunityError('A connection cannot be requested.',403);
  if(!existing)await db.prepare("INSERT OR IGNORE INTO g4_friends VALUES(?,?,?,'pending',?)").bind(a,c,me,now).run();
  else if(['declined','removed'].includes(existing.status))throw new CommunityError('This connection was closed. Contact the member outside G4 Money before requesting again.');
 }else if(['acceptFriend','declineFriend','removeFriend','blockFriend'].includes(b.type)){
  if(typeof b.friend!=='string')throw new CommunityError('Select a connection.');const [a,c]=friendPair(me,b.friend);
  const accept=b.type==='acceptFriend',decline=b.type==='declineFriend',status=accept?'accepted':decline?'declined':b.type==='blockFriend'?'blocked':'removed';
  const update=db.prepare(`UPDATE g4_friends SET status=?,updated=? WHERE member_a=? AND member_b=? ${accept||decline?"AND status='pending' AND requester<>?":"AND status IN ('pending','accepted')"}`).bind(status,now,a,c,...(accept||decline?[me]:[]));
  const statements=[update];if(!accept)statements.push(db.prepare("UPDATE g4_games SET status='cancelled',winner=NULL,version=version+1,updated=? WHERE member_a=? AND member_b=? AND status IN ('invited','active') AND EXISTS(SELECT 1 FROM g4_friends WHERE member_a=? AND member_b=? AND status=?)").bind(now,a,c,a,c,status));
  const result=await db.batch(statements);if(!result[0].meta.changes)throw new CommunityError('Connection changed. Refresh before trying again.',409);
 }else if(b.type==='inviteGame'){
  if(typeof b.friend!=='string'||typeof b.key!=='string'||!b.key.trim()||b.key.length>100)throw new CommunityError('Select a friend and a game reference.');
  const [a,c]=friendPair(me,b.friend),saved=await db.prepare('SELECT member_a,member_b FROM g4_games WHERE challenger=? AND request_key=?').bind(me,b.key).first<any>();
  if(saved){if(saved.member_a!==a||saved.member_b!==c)throw new CommunityError('Game reference already used.',409);return reply(await snapshot(me));}
  try{const r=await db.prepare("INSERT INTO g4_games(id,member_a,member_b,challenger,request_key,status,board,turn,created,updated) SELECT ?,?,?,?,?,'invited',?,?,?,? WHERE EXISTS(SELECT 1 FROM g4_friends WHERE member_a=? AND member_b=? AND status='accepted')").bind(crypto.randomUUID(),a,c,me,b.key,JSON.stringify(emptyBoard()),me,now,now,a,c).run();if(!r.meta.changes)throw new CommunityError('Only accepted friends can receive game invitations.',403);}catch(e){if((e as Error).message.includes('UNIQUE constraint'))throw new CommunityError('An invitation or game is already open with this friend.',409);throw e;}
 }else if(['acceptGame','cancelGame','move'].includes(b.type)){
  if(typeof b.game!=='string'||!Number.isSafeInteger(b.version)||b.version<0)throw new CommunityError('Select a current game.');
  const g=await db.prepare('SELECT * FROM g4_games WHERE id=? AND (member_a=? OR member_b=?)').bind(b.game,me,me).first<any>();if(!g)throw new CommunityError('Game unavailable.',404);
  if(g.version!==b.version)throw new CommunityError('Game changed. The board has been refreshed; try again.',409);
  let board=JSON.parse(g.board),status=g.status,turn=g.turn,winner=g.winner;
  if(b.type==='acceptGame'){if(g.status!=='invited'||g.challenger===me)throw new CommunityError('Only the invited friend can accept.',403);status='active';}
  if(b.type==='cancelGame'){if(!['invited','active'].includes(g.status))throw new CommunityError('This game has ended.');status='cancelled';winner=null;}
  if(b.type==='move'){if(g.status!=='active'||g.turn!==me)throw new CommunityError('Wait for your turn in an active game.',409);const disc=g.challenger===me?1:2,result=dropDisc(board,b.column,disc);board=result.board;status=result.winner||result.draw?'finished':'active';winner=result.winner?me:null;turn=g.member_a===me?g.member_b:g.member_a;}
  const r=await db.prepare("UPDATE g4_games SET board=?,status=?,turn=?,winner=?,version=version+1,updated=? WHERE id=? AND version=? AND EXISTS(SELECT 1 FROM g4_friends WHERE member_a=? AND member_b=? AND status='accepted')").bind(JSON.stringify(board),status,turn,winner,now,g.id,g.version,g.member_a,g.member_b).run();if(!r.meta.changes)throw new CommunityError('Game or friendship changed. Refresh before trying again.',409);
 }else throw new CommunityError('Choose a supported community action.');
 return reply(await snapshot(me));
 }catch(e){if(e instanceof CommunityError)return reply({error:e.message},e.status);if(e instanceof Error&&!/D1_|SQL|constraint/i.test(e.message))return reply({error:e.message},400);return reply({error:'Action could not be confirmed. Refresh before retrying.'},503);}}
