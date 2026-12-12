import handler from 'vinext/server/fetch-handler';
export default {
 async fetch(request:Request,env:Cloudflare.Env,ctx:ExecutionContext){
  // External hosting must never accept platform identity headers supplied by a visitor.
  const safe=new Request(request);for(const key of [...safe.headers.keys()])if(key.startsWith('oai-'))safe.headers.delete(key);
  const cf=Reflect.get(request,'cf');if(cf!==undefined)Object.defineProperty(safe,'cf',{value:cf,enumerable:true,configurable:true});
  const response=await handler.fetch(safe,env,ctx);const headers=new Headers(response.headers);
  headers.set('Cache-Control','private, no-store');headers.set('X-Content-Type-Options','nosniff');headers.set('Referrer-Policy','strict-origin-when-cross-origin');headers.set('X-Frame-Options','DENY');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
 }
};
