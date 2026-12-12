/** Sandbox authentication only. No account creation, deposits, withdrawals or order API exists here. */
export const DRIVEWEALTH_SANDBOX='https://bo-api.drivewealth.io/back-office/auth/tokens';
export type DriveWealthSettings=Record<string,unknown>;
export function driveWealthStatus(settings:DriveWealthSettings){
 const fields=['DRIVEWEALTH_SANDBOX_CLIENT_ID','DRIVEWEALTH_SANDBOX_CLIENT_SECRET','DRIVEWEALTH_SANDBOX_APP_KEY'] as const;
 const configured=fields.every(key=>typeof settings[key]==='string'&&!!(settings[key] as string).trim());
 return {provider:'DriveWealth',environment:'sandbox',configured,authenticationOnly:true,liveOrdersEnabled:false,fundingEnabled:false,customerOnboardingEnabled:false,remittanceInvestmentOnly:true};
}
export function createDriveWealthConnection(settings:DriveWealthSettings,request:typeof fetch=fetch,now=Date.now){
 let verifiedUntil=0,lastAttempt=-Infinity,inflight:Promise<{authenticated:true;checkedAt:string;tokenExpiresAt:string}>|null=null;
 let checkedAt='';
 function result(){return {authenticated:true as const,checkedAt,tokenExpiresAt:new Date(verifiedUntil).toISOString()};}
 async function authenticate(){
  if(!driveWealthStatus(settings).configured)throw Error('DriveWealth sandbox credentials are not configured.');
  if(verifiedUntil>now()+300000)return result();
  if(inflight)return inflight;
  if(now()-lastAttempt<30000)throw Error('Wait 30 seconds before retrying the sandbox connection check.');
  lastAttempt=now();
  inflight=(async()=>{
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
   let stage='request';
   try{
    const response=await request(DRIVEWEALTH_SANDBOX,{method:'POST',redirect:'manual',signal:controller.signal,headers:{'Content-Type':'application/json','dw-client-app-key':String(settings.DRIVEWEALTH_SANDBOX_APP_KEY).trim()},body:JSON.stringify({clientID:String(settings.DRIVEWEALTH_SANDBOX_CLIENT_ID).trim(),clientSecret:String(settings.DRIVEWEALTH_SANDBOX_CLIENT_SECRET).trim()})});
    stage='response-'+response.status;
    if(!response.ok){await response.body?.cancel();throw Error('rejected');}
    stage='parse';
    const body=await response.json() as Record<string,unknown>,seconds=Number(body.expires_in);
    stage='validate';
    if(body.token_type!=='Bearer'||typeof body.access_token!=='string'||!body.access_token.trim()||!Number.isFinite(seconds)||seconds<60||seconds>86400)throw Error('invalid');
    // This stage needs no downstream call: deliberately discard the token and retain only expiry metadata.
    // Repeated checks reuse that result rather than requesting a fresh session token.
    checkedAt=new Date(now()).toISOString();verifiedUntil=now()+seconds*1000;return result();
   }catch{throw Error('DriveWealth sandbox authentication could not be verified ('+stage+'). Check the three sandbox credentials and retry. No account, funding or order request was sent.');}
   finally{clearTimeout(timer);}
  })();const active=inflight;try{return await active;}finally{if(inflight===active)inflight=null;}
 }
 return {status:()=>({...driveWealthStatus(settings),lastSuccessfulCheck:checkedAt||null}),authenticate};
}
