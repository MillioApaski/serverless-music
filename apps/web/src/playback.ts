import {player,type QueueEntry,type Candidate} from '../../../packages/player/src/engine';
import {Ranking} from '../../../packages/player/src/ranking';
import type {Source,Track} from '../../../packages/core/src/index';
import {catalog,credit,directId,helixId,pilotSourceId,pilotRecording,fileName,approvedRecording} from '../../../packages/core/src/pilot-track';
import {compareTracks} from '../../../packages/playlist/src/match';
import {SourceClient} from '../../../packages/source-runtime/src/client';
import {collection,scriptText} from './library';

export const ranking=new Ranking();
export const engine=player();
export const currentCode=()=>engine.track?.id.slice((pilotSourceId+':').length)??'';
export const now=()=>catalog.get(currentCode());
const byName=new Map<string,Track[]>();
const normalized=(title:string)=>title.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,'');
for(const t of catalog.values()){
 const k=normalized(t.title);byName.set(k,[...byName.get(k)??[],t]);
}
export function suggested(t:Track){
 return byName.get(normalized(t.title))?.find(r=>['review','likely'].includes(compareTracks(t,r)));
}
export function code(t:Track){
 const exact=pilotRecording(t);
 if(exact||t.isrc)return exact;
 const links=collection.value.links;
 const ref=links[t.id];
 const matched=ref?.startsWith?.('local:')?ref:links[ref];
 if(matched?.startsWith?.('local:')&&catalog.has(matched.slice(6)))return matched.slice(6);
}
let sources:Source[]=[];
export function registry(list:Source[]){sources=list}
export const queueId=(key:string)=>pilotSourceId+':'+key;
export function entry(key:string):QueueEntry{
 const t=catalog.get(key)!;
 const candidates=()=>{
  const ids=key.startsWith('helix-')?[helixId]:[pilotSourceId,directId];
  const preferences=collection.value.settings;
  const routes=ranking.list(sources.filter(s=>ids.includes(s.id)),preferences);
  return routes.flatMap(s=>{
   const modes=s.id===pilotSourceId?['proxy']:s.id===directId?['direct']:['direct','proxy'];
   return modes.map(mode=>{
    let started=0;
    const attempt:Candidate={
      name:s.name+' · '+mode,ttl:mode==='proxy'?300000:undefined,
      success:()=>{if(started){ranking.mark(s.id,true,performance.now()-started);started=0}},
      failure:()=>ranking.mark(s.id,false,started?performance.now()-started:18000),
      resolve:async signal=>{
       started=performance.now();
       const script=await scriptText(s,signal);signal.throwIfAborted();
       const client=new SourceClient();
       const stop=()=>client.dispose();
       signal.addEventListener('abort',stop,{once:true});
       try{
        await client.load(script,s);
        const url=await client.request({source:'local',action:'musicUrl',info:{type:s.supportedQualities[0],musicInfo:{isrc:key,filename:fileName(key)}}});
        if(!approvedRecording(s.id,url)||url.split('/').at(-1)!==encodeURIComponent(fileName(key)!))throw Error('音源返回了其他录音');
        const res=await fetch('/api/playback/session',{method:'POST',headers:{'content-type':'application/json'},signal,redirect:'manual',body:JSON.stringify({sourceId:s.id,url,mode})});
        if([401,403].includes(res.status)||res.type==='opaqueredirect'){window.dispatchEvent(new Event('session-expired'));throw Error('登录失效')}
        if(!res.ok)throw Error('播放凭证申请失败');
        return (await res.json() as {url:string}).url;
       }finally{signal.removeEventListener('abort',stop);client.dispose()}
      }
    };
    return attempt;
   });
  });
 };
 return {id:queueId(key),title:t.title,artist:t.artists.join(' / ')+' · '+credit(key).label,candidates,resolve:async()=>{throw Error('音源不可用')}};
}
export function play(t:Track,mode:'play'|'enqueue'|'next'='play'){
 const key=code(t);if(!key)return;
 const e=entry(key);
 engine.enqueue(e,mode==='next');
 if(mode==='play')void engine.playQueued(e.id);
}
export function playList(tracks:Track[]){
 const codes=tracks.map(code).filter((c):c is string=>!!c);
 if(!codes.length)return;
 engine.replace([...new Set(codes)].map(entry));
 void engine.playQueued(queueId(codes[0]));
}
export function saveProgress(){
 const codes=engine.queue.map(e=>e.id.slice((pilotSourceId+':').length)).filter(c=>catalog.has(c));
 const current=currentCode();
 if(!codes.length||!catalog.has(current))return;
 const position=engine.audio.currentTime||(!engine.audio.src&&current===collection.queue?.current?collection.queue.position:0);
 collection.record({codes,current,position});
}
export function restoreQueue(){
 const q=collection.queue;
 engine.replace((q?.codes??[]).filter(k=>catalog.has(k)).map(entry),q?.current?queueId(q.current):undefined,q?.position);
}
