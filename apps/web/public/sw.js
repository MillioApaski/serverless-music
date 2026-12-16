// No cache of any request or response. Even immutable assets require fresh Access.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.mode!=='navigate'||new URL(req.url).origin!==self.location.origin||new URL(req.url).pathname!=='/')return;
 e.respondWith(fetch(req).catch(()=>new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Serverless Music</title><main style="text-align:center;margin:20vh auto;font-family:sans-serif"><h1>Serverless Music</h1><p>当前离线。联网验证身份后即可打开资料库。</p><a href="/">重试</a></main>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
