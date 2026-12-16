import {sha256,AppError} from '../../../packages/core/src/index';
import {reportSchema,withHealth,type Report} from '../../../packages/core/src/health';
import {boundedText} from '../../../packages/stream-proxy/src/network';
import type {Source} from '../../../packages/core/src/index';
const base='https://raw.githubusercontent.com/MillioApaski/serverless-music/music-health/';
let last:Report=[],refresh=0;
export async function published(sources:Source[],local:boolean){
 if(local)return sources;
 if(Date.now()>=refresh){
  refresh=Date.now()+300000;
  try{
   const r=await fetch(base+'source-health.json',{redirect:'error',signal:AbortSignal.timeout(1800)});
   if(r.ok)last=reportSchema.parse(JSON.parse(await boundedText(r,32768)));
   else await r.body?.cancel();
  }catch{/* Only a fresh, hash-bound report is authoritative. */}
 }
 return sources.map(s=>withHealth(s,last));
}

// Only reviewed, hash-pinned releases can run. The currently bundled copy remains a
// fallback if publication is late, a checksum is wrong or the feed is unreachable.
export async function released(s:Source,assets:Fetcher,origin:string){
 const url=base+'releases/'+s.id+'/'+s.sha256+'.js';
 try{
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(1800)});
  if(r.ok){
   const text=await boundedText(r,262144);
   if(await sha256(text)===s.sha256)return text;
  }else await r.body?.cancel();
 }catch{/* fall back to deployment */}
 const asset=await assets.fetch(new URL(s.scriptUrl,origin));
 const text=await boundedText(asset,262144);
 if(await sha256(text)!==s.sha256)throw new AppError('HASH_MISMATCH','音源校验失败',503);
 return text;
}
