import {z} from 'zod';
import type {Source} from './index';

export const health=z.object({
 id:z.string().regex(/^[a-z0-9-]+$/),version:z.string().max(80),sha256:z.string().regex(/^[a-f0-9]{64}$/),
 checkedAt:z.iso.datetime(),samples:z.array(z.object({
   ok:z.boolean(),ms:z.number().int().nonnegative(),code:z.enum(['ok','runtime','target','network','media']),
 }).strict()).min(1).max(8),
}).strict();
export const reportSchema=z.array(health).max(20);
export type Report=z.infer<typeof reportSchema>;
export function withHealth(source:Source,rows:Report,now=Date.now()):Source{
 const row=rows.find(r=>r.id===source.id&&r.sha256===source.sha256&&r.version===source.version);
 if(!row)return source;
 const age=now-Date.parse(row.checkedAt);
 const count=row.samples.filter(r=>r.ok&&r.code==='ok').length;
 return {...source,checkedAt:row.checkedAt,healthStatus:age<0||age>8*3600000?'stale':
   !count?'unavailable':count<row.samples.length?'partial':'available'};
}
export function audioSignature(b:Uint8Array){
 if(b.length<32)return false;
 const tag=(offset:number)=>String.fromCharCode(...b.slice(offset,offset+4));
 return tag(0).startsWith('ID3')||(b[0]===255&&((b[1]&224)===224))||(tag(0)==='RIFF'&&tag(8)==='WAVE');
}
