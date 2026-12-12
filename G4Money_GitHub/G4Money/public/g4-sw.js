// G4Money: network-only navigation with a generic offline message.
// No account pages, API responses, assets or payment requests are cached.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||request.mode!=='navigate')return;
 event.respondWith(fetch(request).catch(()=>new Response(
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>G4Money · Offline</title><body style="font:18px system-ui;padding:32px;background:#101b28;color:#f3efe5"><h1>You’re offline</h1><p>Connect to the internet and reopen G4Money to access your account and current prices.</p><button onclick="location.reload()" style="font:inherit;padding:12px">Try again</button></body></html>',
  {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
 )));
});
