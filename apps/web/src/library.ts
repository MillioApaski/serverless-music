import {get,set,del} from 'idb-keyval';
import {z} from 'zod';
import {Platform,TrackSchema,sha256,type Source,type Track} from '../../../packages/core/src/index';
import {PlaylistSource} from '../../../packages/playlist/src/import';

const storedTrack=TrackSchema.omit({cover:true}).extend({
  identifiers: z.array(z.object({platform:Platform,id:z.string()})),
});
const list=z.object({id:z.string(),name:z.string().trim().min(1).max(200),tracks:z.array(storedTrack).max(10000),source:PlaylistSource.optional()});
const fields=z.record(z.string(),z.string());
const librarySchema=z.object({
  format:z.literal(1),lists:z.array(list),favorites:z.array(storedTrack),history:z.array(storedTrack).max(200),
  links:fields,lyrics:fields,offsets:z.record(z.string(),z.number()),
  settings:z.object({
    theme:z.enum(['auto','dark','light']),lowPower:z.boolean(),muted:z.array(z.string()),preferred:z.string(),
    quality:z.string(),priority:z.record(z.string(),z.number().min(0).max(100)),volume:z.number().min(0).max(1),
    order:z.enum(['sequential','repeat-all','repeat-one','shuffle']),
  }),
});
export type Library=z.infer<typeof librarySchema>;
export type Playlist=Library['lists'][number];
export const clean=(t:Track)=>storedTrack.parse(t);
export const empty=():Library=>({format:1,lists:[],favorites:[],history:[],links:{},lyrics:{},offsets:{},settings:{
  theme:'auto',lowPower:false,muted:[],preferred:'',quality:'auto',priority:{},volume:.65,order:'sequential',
}});
export async function scriptText(source:Source,signal:AbortSignal){
 const key='source:'+source.sha256;
 const cached=await get<string>(key).catch(()=>undefined);
 if(cached&&await sha256(cached)===source.sha256)return cached;
 const response=await fetch(source.scriptUrl,{signal,redirect:'error'});
 if(!response.ok)throw Error('无法加载音源脚本');
 const script=await response.text();
 if(script.length>262144||await sha256(script)!==source.sha256)throw Error('音源哈希校验失败');
 void set(key,script).catch(()=>{});
 return script;
}
type Local={value:Library;revision:number;operation:string};
type Cloud={snapshot?:string;owner:string;revision:number;operation?:string};
type SavedQueue={codes:string[];current?:string;position:number};
async function encode(value:Library){
 const blob=new Blob([JSON.stringify(value)]);
 if(blob.size>24*1024*1024)throw Error('请先导出备份：资料库过大');
 const body=blob.stream().pipeThrough(new CompressionStream('gzip'));
 const bytes=new Uint8Array(await new Response(body).arrayBuffer());
 if(bytes.length>740000)throw Error('资料库超出云端单次同步上限，请先导出备份');
 let binary='';
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(binary);
}
async function decode(data:string){
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
 const chunks:Uint8Array<ArrayBuffer>[]=[];
 let size=0;
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  if((size+=value.length)>24*1024*1024){await reader.cancel();throw Error('备份超出上限')}
  chunks.push(value);
 }
 return librarySchema.parse(JSON.parse(await new Blob(chunks).text()));
}

export class Collection{
 private listeners=new Set<()=>void>();
 private version=0;
 private local:Local={value:empty(),revision:0,operation:''};
 private timer?:ReturnType<typeof setTimeout>;
 private busy=false;
 private pending=false;
 private epoch=0;
 private onlineSync=true;
 owner='';
 status='连接中';
 conflict?:Cloud;
 queue?:SavedQueue;
 get value(){return this.local.value}
 get key(){return 'account:'+this.owner}
 subscribe=(f:()=>void)=>{this.listeners.add(f);return ()=>{this.listeners.delete(f)}};
 revision=()=>this.version;
 private notify(){this.version++;for(const f of this.listeners)f()}
 private save(){
  void set(this.key,this.local).catch(()=>{this.status='浏览器无法存储，请导出备份';this.notify()});
  this.notify();
 }
 async init(id:string,local:boolean){
  const epoch=++this.epoch;
  this.onlineSync=!local;
  const [stored,queue]=await Promise.all([get<Local>('account:'+id),get<SavedQueue>('queue:'+id)]).catch(()=>[undefined,undefined] as const);
  if(this.epoch!==epoch)return;
  if(stored)this.local={...stored,value:librarySchema.parse(stored.value)};
  this.queue=queue;this.owner=id;
  this.status=local?'本机模式':'正在同步';
  this.notify();
  await this.sync();
 }
 async lock(purge=false){
  const id=this.owner;
  ++this.epoch;clearTimeout(this.timer);
  this.owner='';this.local={value:empty(),revision:0,operation:''};this.queue=this.conflict=undefined;
  this.status='请重新登录';this.notify();
  if(purge&&id)await Promise.all([del('account:'+id),del('queue:'+id),del('registry:'+id)]).catch(()=>{});
 }
 change(update:Partial<Library>){
  if(!this.owner)return;
  this.local={...this.local,value:{...this.value,...update},operation:crypto.randomUUID()};
  if(this.onlineSync&&!this.conflict)this.status='待同步';
  this.save();clearTimeout(this.timer);
  this.timer=setTimeout(()=>void this.sync(),800);
 }
 settings(update:Partial<Library['settings']>){this.change({settings:{...this.value.settings,...update}})}
 track(t:Track,field:'favorites'|'history'){
  const list=this.value[field].filter(r=>r.id!==t.id);
  if(field==='history'||list.length===this.value[field].length)list.unshift(clean(t));
  this.change({[field]:field==='history'?list.slice(0,200):list});
 }
 record(queue:SavedQueue){
  if(!this.owner)return;
  this.queue=queue;
  void set('queue:'+this.owner,queue).catch(()=>{});
 }
 async sync(){
  if(!this.owner||!this.onlineSync||this.conflict)return;
  if(this.busy){this.pending=true;return}
  const epoch=this.epoch;
  const {operation,revision,value}=this.local;
  this.busy=true;
  try{
   const body=operation?JSON.stringify({operation,base:revision,owner:this.owner,snapshot:await encode(value)}):undefined;
   if(this.epoch!==epoch)return;
   const request=async(payload?:string)=>{
    const response=await fetch('/api/library',{method:payload?'POST':'GET',body:payload,headers:{'content-type':'application/json'},redirect:'manual',signal:AbortSignal.timeout(12000)});
    if(response.status===401||response.status===403||response.type==='opaqueredirect'){
      window.dispatchEvent(new Event('session-expired'));throw Error('请重新登录');
    }
    return response;
   };
   let response=await request(body);
   if(response.status===409)response=await request();
   if(!response.ok)throw Error('暂存本机，稍后重试');
   const cloud=await response.json() as Cloud;
   if(this.epoch!==epoch)return;
   if(this.owner!==cloud.owner){window.dispatchEvent(new Event('session-expired'));return}
   if(operation&&cloud.operation===operation){
    this.local.revision=cloud.revision;
    if(operation===this.local.operation)this.local.operation='';
   }else if(cloud.revision!==this.local.revision&&cloud.snapshot){
    const incoming=await decode(cloud.snapshot);
    if(this.epoch!==epoch)return;
    if(this.local.operation){this.conflict=cloud;this.status='同步冲突，请到设置选择版本';this.notify();return}
    this.local={value:incoming,revision:cloud.revision,operation:''};
   }
   this.status=this.local.operation?'待同步':'云端已同步';this.save();
  }catch(error){
   if(epoch===this.epoch){this.status=navigator.onLine?(error instanceof Error?error.message:'同步失败'):'离线 · 暂存本机';this.notify()}
  }finally{
   this.busy=false;
   if(this.pending){this.pending=false;void this.sync()}
  }
 }
 resolve(useLocal:boolean){
  if(!this.conflict)return;
  if(useLocal)this.local.revision=this.conflict.revision;
  else this.local.operation='';
  this.conflict=undefined;
  void this.sync();
 }
 export(){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify({...this.value,queue:this.queue})],{type:'application/json'}));
  link.download='serverless-music.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 }
 async restore(file:File){
  if(file.size>24*1024*1024)throw Error('备份过大');
  const data=JSON.parse(await file.text());
  const library=librarySchema.parse(data);
  const queue=z.object({codes:z.array(z.string()).max(10000),current:z.string().optional(),position:z.number().nonnegative()}).optional().parse(data.queue);
  this.change(library);
  this.record(queue??{codes:[],position:0});
 }
}
export const collection=new Collection();
