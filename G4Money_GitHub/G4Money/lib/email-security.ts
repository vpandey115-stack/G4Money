import {countries} from './model.ts';
export const SESSION_COOKIE='__Host-g4_session';
export function emailAddress(value:unknown){if(typeof value!=='string'||value.trim().length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(value.trim()))throw Error('Enter a valid email address.');return value.trim().toLowerCase();}
export function profileInput(value:any){if(!value||typeof value.name!=='string'||value.name.trim().length<1||value.name.trim().length>80||!countries.some(c=>c[0]===value.country)||(value.role!==undefined&&!['sender','recipient'].includes(value.role)))throw Error('Enter your name and country.');return {name:value.name.trim(),country:value.country,role:(value.role||'sender') as 'sender'|'recipient'};}
export function codeInput(value:unknown){if(typeof value!=='string'||!/^\d{6}$/.test(value))throw Error('Enter the six-digit code from your email.');return value;}
export async function sha256(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(b=>b.toString(16).padStart(2,'0')).join('');}
function b64(bytes:Uint8Array){return btoa(String.fromCharCode(...bytes));}
export function validSessionKey(raw:string|undefined){try{return !!raw&&atob(raw).length===32;}catch{return false;}}
async function key(raw:string){let bytes;try{bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));}catch{throw Error('Session encryption is not configured.');}if(bytes.length!==32)throw Error('Session encryption is not configured.');return crypto.subtle.importKey('raw',bytes,{name:'AES-GCM'},false,['encrypt','decrypt']);}
export async function encryptToken(token:string,rawKey:string){const iv=crypto.getRandomValues(new Uint8Array(12));const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(rawKey),new TextEncoder().encode(token));return b64(iv)+'.'+b64(new Uint8Array(encrypted));}
export async function decryptToken(cipher:string,rawKey:string){const [iv,payload]=cipher.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:Uint8Array.from(atob(iv),c=>c.charCodeAt(0))},await key(rawKey),Uint8Array.from(atob(payload),c=>c.charCodeAt(0))));}
export function newSessionId(){return Array.from(crypto.getRandomValues(new Uint8Array(32))).map(b=>b.toString(16).padStart(2,'0')).join('');}
export function cookieSession(cookie:string|null){const value=cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(SESSION_COOKIE+'='))?.slice(SESSION_COOKIE.length+1);return value&&/^[a-f0-9]{64}$/.test(value)?value:null;}
export function sessionCookie(id:string,seconds:number){return `${SESSION_COOKIE}=${id}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.max(0,Math.floor(seconds))}`;}
export function requireOrigin(req:Request){if(req.headers.get('Origin')!==new URL(req.url).origin)throw Error('Use the G4 Money website to submit this request.');if(req.headers.get('Sec-Fetch-Site')==='cross-site')throw Error('Cross-site requests are not allowed.');}
