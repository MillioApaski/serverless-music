import {it,expect} from 'vitest';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {library} from '../apps/worker/src/library';
import {app} from '../apps/worker/src/index';
import {approvedRecording,catalog,pilotPlaylist,pilotRecording,pilotSourceId,pilotAudioUrl,helixId} from '../packages/core/src/pilot-track';
import {importFile} from '../packages/playlist/src/import';
import {Ranking} from '../packages/player/src/ranking';
import {ManifestSchema} from '../packages/core/src/index';
import {audioSignature,withHealth,type Report} from '../packages/core/src/health';
import registry from '../sources/registry/sources.json';
import {SourceRuntime} from '../packages/source-runtime/src/runtime';
import {parseLyrics} from '../apps/web/src/lyrics';
import {PlayerEngine} from '../packages/player/src/engine';

function database(){
 const db=new DatabaseSync(':memory:');
 const migration=readFileSync('migrations/0001_library.sql','utf8');
 db.exec(migration);db.exec(migration);
 return {prepare(sql:string){
  const stmt=db.prepare(sql);
  return {bind(...values:string[]){
   return {run:async()=>({meta:stmt.run(...values)}),first:async()=>stmt.get(...values)};
  }};
 }} as unknown as D1Database;
}
it('runs the migration twice and isolates accounts; retries and conflicts are atomic',async()=>{
 const db=database();
 const owner='a'.repeat(64), other='b'.repeat(64);
 const change={owner,base:0,operation:crypto.randomUUID(),snapshot:'YWJj'};
 expect((await library(db,owner,change)).revision).toBe(1);
 expect((await library(db,owner,change)).revision).toBe(1);
 expect((await library(db,other)).revision).toBe(0);
 await expect(library(db,other,change)).rejects.toMatchObject({status:403});
 const race=await Promise.allSettled([1,2].map(n=>library(db,owner,{...change,base:1,operation:crypto.randomUUID(),snapshot:btoa(String(n))})));
 expect(race.map(v=>v.status).sort()).toEqual(['fulfilled','rejected']);
 expect((await library(db,owner)).revision).toBe(2);
 await expect(library(db,owner,change)).rejects.toMatchObject({status:409});
});
it('refuses library writes without same-origin JSON and prevents cross-account snapshot access',async()=>{
 const env={APP_ENV:'local',DEV_IDENTITY:'one',DB:database()};
 const path='http://localhost/api/library';
 const get=async(e=env)=>await (await app.request(path,{},e)).json() as {owner:string;revision:number;snapshot?:string};
 const first=await get();
 const body=JSON.stringify({owner:first.owner,base:0,operation:crypto.randomUUID(),snapshot:'YWJj'});
 expect((await app.request(path,{method:'POST',body},env)).status).toBe(403);
 const post={method:'POST',headers:{origin:'http://localhost','content-type':'application/json'},body};
 expect((await app.request(path,post,env)).status).toBe(200);
 expect((await get()).snapshot).toBe('YWJj');
 const other={...env,DEV_IDENTITY:'two'};
 expect((await get(other)).snapshot).toBeUndefined();
 expect((await app.request(path,post,other)).status).toBe(403);
});
it('retains an unmatched row and checks the full source, URL and recording pairing',()=>{
 const t=importFile(pilotPlaylist).tracks;
 expect(t.map(pilotRecording)).toEqual(['USUAN1400037',undefined,'USUAN1400011','USUAN1100772']);
 expect(catalog.size).toBeGreaterThan(1400);
 expect(approvedRecording(pilotSourceId,pilotAudioUrl)).toBe(true);
 for(const url of [pilotAudioUrl+'?bad=1',pilotAudioUrl.replace('Carefree','unknown')])expect(approvedRecording(pilotSourceId,url)).toBe(false);
 expect(approvedRecording(helixId,pilotAudioUrl)).toBe(false);
});
it('marks stale reports and rejects HTML fake successes',()=>{
 const s=ManifestSchema.parse(registry[1]);
 const now=Date.now(),rows:Report=[{...s,checkedAt:new Date(now).toISOString(),samples:[{ok:true,code:'ok',ms:100},{ok:false,code:'network',ms:101}]}];
 expect(withHealth(s,rows,now).healthStatus).toBe('partial');
 expect(withHealth(s,rows,now+9*3600000).healthStatus).toBe('stale');
 expect(withHealth({...s,version:'rollback'},rows).healthStatus).toBe('untested');
 expect(audioSignature(new TextEncoder().encode('<html>'+'.'.repeat(200)))).toBe(false);
 expect(audioSignature(new TextEncoder().encode('ID3'+'.'.repeat(200)))).toBe(true);
});
it('prefers explicit source, falls back after two failures and admits a later probe',()=>{
 const pref={muted:[],preferred:pilotSourceId,quality:'auto',priority:{}};
 const r=new Ranking(),s=registry.slice(1,3).map(v=>ManifestSchema.parse(v));
 r.mark(pilotSourceId,false,100,0);r.mark(pilotSourceId,false,100,1);
 expect(r.list(s,pref,2)).toEqual([s[1]]);
 expect(r.list(s,pref,30002)[0].id).toBe(pilotSourceId);
 r.mark(pilotSourceId,true,120,30002);
 expect(r.stats.get(pilotSourceId)?.streak).toBe(0);
});
it('provides codecs in QuickJS and preserves form encoding across the bridge',async()=>{
 const script=`lx.on('request',async()=>{
 const b=Buffer.from('中文');
 const zip=await lx.utils.zlib.deflateRaw(b);
 const value=await lx.utils.zlib.inflateRaw(zip);
 const body=await new Promise((ok,no)=>lx.request('https://example.com',{method:'POST',form:{a:'1 +'}},(e,r)=>e?no(e):ok(r.body)));
 return [value.toString(),lx.utils.crypto.md5('abc'),lx.utils.crypto.randomBytes(8).length,body,Buffer.from('6162','hex').toString('base64'),lx.utils.crypto.aesEncrypt('words','aes-128-ecb','1234567890123456','').length];
 });lx.send('inited',{sources:{local:{type:'music',actions:['musicUrl'],qualitys:[]}}});`;
 const rt=await SourceRuntime.create(script,async r=>({statusCode:200,headers:{},body:r.body!}));
 try{expect(await rt.request({source:'local',action:'musicUrl',info:{}})).toEqual(['中文','900150983cd24fb0d6963f7d28e17f72',8,'a=1%20%2B','YWI=',16])}finally{rt.dispose()}
});
it('parses plain, line, enhanced LRC, translated and repeated timestamps',()=>{
 const rows=parseLyrics('[offset:100]\n[00:01.00][00:03.00]<00:01.10>你<00:02.20>好|Hello|ni hao');
 expect(rows.map(l=>l.at)).toEqual([.9,2.9]);
 expect(rows[0]).toMatchObject({text:'你好',translation:'Hello',roman:'ni hao'});
 expect(rows[0].words[0].at).toBe(1);
 expect(parseLyrics('hello')[0].at).toBe(-1);
});
function fake(){
 const a=Object.assign(new EventTarget(),{preload:'',currentTime:0,duration:20,src:'',load(){},pause(){},removeAttribute(){this.src=''},async play(){}});
 return {a,p:new PlayerEngine(a as unknown as HTMLAudioElement)};
}
it('renews an expired media session once then changes transport without changing songs',async()=>{
 const {p,a}=fake();let n=0;
 const resolve=async()=>'/one-'+ ++n;
 p.replace([{id:'one',title:'one',artist:'x',resolve,candidates:()=>[{name:'primary',ttl:-1,resolve},{name:'secondary',resolve:async()=>'/other'}]}]);
 await p.playQueued('one');
 a.dispatchEvent(new Event('error'));
 await expect.poll(()=>a.src).toBe('/one-2');
 a.dispatchEvent(new Event('error'));
 await expect.poll(()=>a.src).toBe('/other');
 expect(p.track?.id).toBe('one');
});
it('stops an all-failed repeat queue, but does not consume a blocked song',async()=>{
 const {p,a}=fake();let count=0;
 p.setOrder('repeat-all');
 p.replace(['one','two'].map(id=>({id,title:id,artist:'x',resolve:async()=>{count++;throw Error('offline')}})));
 await p.playQueued('one');
 await expect.poll(()=>p.failures.size).toBe(2);
 expect(count).toBe(2);expect(p.state).toBe('error');
 a.play=async()=>{throw new DOMException('gesture','NotAllowedError')};
 p.replace(['one','two'].map(id=>({id,title:id,artist:'x',resolve:async()=>'/'+id})));
 await p.playQueued('one');
 expect(p.state).toBe('blocked');expect(p.failures.size).toBe(0);expect(p.track?.id).toBe('one');
});
it('uses the bundled last-good script instead of a mismatched or broken publication',async()=>{
 const {released}=await import('../apps/worker/src/health');
 const {vi}=await import('vitest');
 const s=ManifestSchema.parse(registry[1]);
 const good=readFileSync('apps/web/public'+s.scriptUrl,'utf8');
 vi.stubGlobal('fetch',async()=>new Response('lx.send("inited", {})'));
 const assets={fetch:async()=>new Response(good)} as unknown as Fetcher;
 try{
  expect(await released(s,assets,'https://music.example.com')).toBe(good);
  await expect(released({...s,sha256:'0'.repeat(64)},assets,'https://music.example.com')).rejects.toMatchObject({status:503});
 }finally{vi.unstubAllGlobals()}
});
