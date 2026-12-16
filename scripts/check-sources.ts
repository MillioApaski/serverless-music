import {readFile,writeFile} from 'node:fs/promises';
import {SourceRuntime} from '../packages/source-runtime/src/runtime';
import {sha256,ManifestSchema} from '../packages/core/src/index';
import {audioSignature,reportSchema,type Report} from '../packages/core/src/health';
import {approvedRecording,fileName,helixId} from '../packages/core/src/pilot-track';
import {authorizeTarget} from '../packages/source-sdk/src/policy';
import registry from '../sources/registry/sources.json' with {type:'json'};

const report:Report=[];
for(const s of registry.map(v=>ManifestSchema.parse(v))){
 if(!/^\/sources\/[a-z0-9-]+\.js$/.test(s.scriptUrl))throw Error('Unexpected script path');
 const script=await readFile('apps/web/public'+s.scriptUrl,'utf8');
 if(await sha256(script)!==s.sha256)throw Error('Checksum mismatch: '+s.id);
 const samples:Report[number]['samples']=[];
 const ids=s.id==='audio-test'?['glow']:s.id===helixId?['helix-1','helix-2']:['USUAN1400037','USUAN1400011','USUAN1100772'];
 for(const isrc of ids){
  const start=Date.now();
  let code:typeof samples[number]['code']='runtime';
  let rt:SourceRuntime|undefined;
  try{
   rt=await SourceRuntime.create(script,async()=>{throw Error('Unexpected bridge')});
   const {sources}=rt.capabilities;
   if(Object.keys(sources).length!==1||sources.local?.actions.join()!==s.supportedActions.join()||sources.local.qualitys.join()!==s.supportedQualities.join())throw Error('Capability change');
   const url=await rt.request({source:'local',action:'musicUrl',info:{musicInfo:{isrc,filename:fileName(isrc)}}});
   code='target';
   authorizeTarget(url,'GET',s.allowedHosts);
   if(s.id==='audio-test'?url!=='https://audio-test.convert-alpha.cc/tone.wav':
    (!approvedRecording(s.id,url)||!url.endsWith('/'+encodeURIComponent(fileName(isrc)!))))throw Error('Unexpected resolution');
   code='network';
   const r=await fetch(url,{redirect:'error',headers:{Range:'bytes=0-255'},signal:AbortSignal.timeout(10000)});
   const reader=r.body?.getReader();
   if(!reader)throw Error('No audio');
   try{
    code='media';
    if(![200,206].includes(r.status)||!/^audio\/|^application\/octet-stream/i.test(r.headers.get('content-type')||''))throw Error('Wrong type');
    const bytes=new Uint8Array(256);
    let used=0;
    while(used<32){
     const chunk=await reader.read();if(chunk.done)break;
     const part=chunk.value.subarray(0,bytes.length-used);
     bytes.set(part,used);used+=part.length;
    }
    if(!audioSignature(bytes.subarray(0,used)))throw Error('Wrong media');
    code='ok';
   }finally{await reader.cancel().catch(()=>{})}
  }catch{/* No response bodies, headers or URLs enter the publication artifact. */}
  finally{rt?.dispose()}
  samples.push({ms:Date.now()-start,ok:code==='ok',code});
 }
 const {id,version,sha256:hash}=s;
 report.push({id,version,sha256:hash,checkedAt:new Date().toISOString(),samples});
}
console.log(JSON.stringify(report));
await writeFile('source-health.json',JSON.stringify(reportSchema.parse(report)));
