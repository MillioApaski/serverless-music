// Privileged job: Node builtins only. Never import, eval or copy executable artifact bytes.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const registry=await read('sources/registry/sources.json');
const rows=await read('incoming/source-health.json');
if(!Array.isArray(rows)||rows.length!==registry.length)throw Error('Invalid feed');
const out=[];
for(const s of registry){
 const row=rows.find(r=>r.id===s.id);
 if(!row||row.sha256!==s.sha256||row.version!==s.version||
    !Number.isFinite(Date.parse(row.checkedAt))||Math.abs(Date.now()-Date.parse(row.checkedAt))>3600000||
    !Array.isArray(row.samples)||row.samples.length!==(s.id==='audio-test'?1:s.id==='soundhelix'?2:3))throw Error('Invalid metadata');
 const samples=row.samples.map(({code,ok,ms})=>{
   if(!['ok','runtime','target','network','media'].includes(code)||ok!==(code==='ok')||
      !Number.isSafeInteger(ms)||ms<0||ms>120000)throw Error('Invalid sample');
   return {ok,code,ms};
 });
 const {id,sha256,version}=s;
 out.push({id,sha256,version,checkedAt:new Date(row.checkedAt).toISOString(),samples});
 if(!samples.every(v=>v.ok))continue;
 const file=await readFile('apps/web/public'+s.scriptUrl);
 if(createHash('sha256').update(file).digest('hex')!==sha256)throw Error('Script changed');
 const dir='feed/releases/'+id;
 await mkdir(dir,{recursive:true});
 await writeFile(dir+'/'+sha256+'.js',file);
 await writeFile(dir+'/current.json',JSON.stringify({version,sha256}));
}
await writeFile('feed/source-health.json',JSON.stringify(out));
