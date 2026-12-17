import React,{useState,useEffect,useRef,useReducer} from 'react';
import {createRoot} from 'react-dom/client';
import {Compass,Radio,FolderInput,Search,FlaskConical,ArrowUpRight,Play,Pause,SkipBack,SkipForward,Volume2,Check,LoaderCircle,Music2,AlertCircle,RotateCcw,ListMusic,X} from 'lucide-react';
import {SourceClient} from '../../../packages/source-runtime/src/client';
import {player,type PlaybackOrder,type QueueEntry} from '../../../packages/player/src/engine';
import {sha256,type Source} from '../../../packages/core/src/index';
import {testTracks,type TestTrack} from '../../../packages/core/src/test-tracks';
import {PlaylistImport} from './playlist-import';
import {MusicSearch} from './music-search';
import './style.css';

import {Disc3,Heart,History,Settings2,Library,Mic2} from 'lucide-react';
import {set,get} from 'idb-keyval';
import {collection as lib,scriptText} from './library';
import {Catalog,Lists,Lyrics,Preferences,SourceSettings,Credit} from './pages';
import {currentCode,now,registry,restoreQueue,saveProgress} from './playback';
import {catalogSources} from '../../../packages/core/src/pilot-track';
if('serviceWorker' in navigator&&import.meta.env.PROD) void navigator.serviceWorker.register('/sw.js').catch(()=>{});
import {PageHeading,Art,Select,Empty} from './ui';
import {Discover} from './discover';
import {pageNames,pageUrl,readPage,type Page} from './navigation';
import {ArrowLeft,Cloud,AudioLines} from 'lucide-react';
const navigation=[
 [{id:'overview',icon:Compass},{id:'catalog',icon:Disc3},{id:'search',icon:Search}],
 [{id:'lists',icon:Library},{id:'favorites',icon:Heart},{id:'history',icon:History},{id:'import',icon:FolderInput}],
] as const;
const mobileNavigation=[{id:'overview',icon:Compass,label:'发现'},{id:'search',icon:Search,label:'搜索'},{id:'lists',icon:Library,label:'收藏库'},{id:'import',icon:FolderInput,label:'导入'}] as const;
const libraryPages=['lists','favorites','history'] as const;
type PlaybackMode='direct'|'redirect'|'proxy';
type Result={name:string;status:'passed'|'failed';ms:number;detail:string};
const engine=player();
const playbackOrders: Record<PlaybackOrder,string> = {
 sequential:'顺序播放', shuffle:'随机播放', 'repeat-all':'列表循环', 'repeat-one':'单曲循环',
};
async function api(path:string,body?:unknown,signal?:AbortSignal){const response=await fetch(path,body===undefined?{signal}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal});const data:any=await response.json();if(!response.ok)throw new Error(data.error?.message||`HTTP ${response.status}`);return data}
const demoScript=`lx.on(lx.EVENT_NAMES.request, async () => 'isolated');lx.send(lx.EVENT_NAMES.inited,{sources:{local:{type:'music',actions:['musicUrl'],qualitys:[]}}});`;
function App(){
 const [page,show]=useState<Page>(readPage);
 const content=useRef<HTMLElement>(null);
 function setPage(target:Page){
  if(page===target){window.scrollTo({top:0});return}
  history.pushState(null,'',pageUrl(target));show(target);
 }
 useEffect(()=>{
  const update=()=>show(readPage());
  window.addEventListener('popstate',update);window.addEventListener('hashchange',update);
  return()=>{window.removeEventListener('popstate',update);window.removeEventListener('hashchange',update)};
 },[]);
 const didMount=useRef(false);const [sources,setSources]=useState<Source[]>([]);const [error,setError]=useState('');const [identity,setIdentity]=useState('正在检查');const [running,setRunning]=useState(false);const [results,setResults]=useState<Result[]>([]);const [playMode,setPlayMode]=useState<PlaybackMode>('direct');const [labSourceId,setLabSourceId]=useState('poc-owned');const [progress,setProgress]=useState(0);const [duration,setDuration]=useState(0);const [volume,setVolume]=useState(.65);
 const [labTrackId,setLabTrackId]=useState<TestTrack['id']>(testTracks[0].id);
 const [order,setOrder]=useState<PlaybackOrder>('sequential');
 const [queueOpen,setQueueOpen]=useState(false);
 const queueTrigger=useRef<HTMLButtonElement>(null);
 const queueClose=useRef<HTMLButtonElement>(null);
 const showQueue=()=>setQueueOpen(true);
 const dismissQueue=()=>{setQueueOpen(false);queueTrigger.current?.focus()};
 useEffect(()=>{if(queueOpen)queueClose.current?.focus()},[queueOpen]);
 const toggleLyrics=()=>{
  if(page!=='lyrics'){setLastPage(page);setPage('lyrics')}else setPage(lastPage);
 };
 const [,refreshPlayer]=useReducer((revision:number)=>revision+1,0);
 React.useSyncExternalStore(lib.subscribe,lib.revision);
 const state=engine.state;
 const prefs=lib.value.settings;
 const [locked,setLocked]=useState(false);
 const [offline,setOffline]=useState(!navigator.onLine);
 const [lastPage,setLastPage]=useState<Page>('overview');
 function lock(){
   engine.replace([]);setLocked(true);void lib.lock();
 }
 async function logout(){
   if(!confirm('清除本机资料库及未同步操作并退出？'))return;
   const cleared=lib.lock(true);lock();await cleared;location.assign('/cdn-cgi/access/logout');
 }
 useEffect(()=>{
   setOrder(prefs.order);setVolume(prefs.volume);
   const media=matchMedia('(prefers-color-scheme: dark)');
   const update=()=>document.documentElement.dataset.theme=prefs.theme==='auto'?(media.matches?'dark':'light'):prefs.theme;
   update();media.addEventListener('change',update);return ()=>media.removeEventListener('change',update);
 },[prefs]);
 const clients=useRef(new Set<SourceClient>());
 useEffect(()=>{
  document.title=(page==='overview'?'':pageNames[page]+' · ')+'Serverless Music';
  window.scrollTo({top:0});
  if(didMount.current)content.current?.focus({preventScroll:true});
  didMount.current=true;
 },[page]);
 useEffect(()=>{
  const shortcut=(e:KeyboardEvent)=>{
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault();if(page!=='search'){history.pushState(null,'',pageUrl('search'));show('search')}
    requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('#metadata-query')?.focus());
   }
  };
  window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);
 },[page]);
 useEffect(()=>{
  let expired=false;
  const expire=()=>{expired=true;lock()};
  const auth=async()=>{
    const r=await fetch('/api/me',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000)});
    if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error('登录失效');
    return r.json() as Promise<{id:string;mode:string}>;
  };
  async function start(){
    try{
      const me=await auth();
      setIdentity(me.mode==='local'?'本地验证身份':'Access 已验证');
      const list=await api('/api/sources').then(d=>{
       void set('registry:'+me.id,d.sources).catch(()=>{});return d.sources as Source[];
      }).catch(()=>get<Source[]>('registry:'+me.id));
      if(expired)return;
      if(!list)throw Error('音源注册表读取失败');
      registry(list);setSources(list);
      await lib.init(me.id,me.mode==='local');
      if(!expired&&!engine.track)restoreQueue();
    }catch{expire()}
  }
  void start();
  const recheck=async()=>{
    if(!lib.owner||document.hidden||expired||!navigator.onLine)return;
    try{if((await auth()).id!==lib.owner)expire();else void lib.sync()}catch{expire()}
  };
  const visibility=()=>{
    if(document.hidden){document.documentElement.dataset.lock='yes';return}
    void recheck().finally(()=>{document.documentElement.dataset.lock='no'});
  };
  const network=()=>{setOffline(!navigator.onLine);void recheck()};
  const unsub=engine.subscribe(()=>{
    refreshPlayer();
    setError(engine.state==='blocked'?engine.error:engine.state==='error'?'播放失败，请检查音源或重试':'');
    const t=now();
    if(engine.state==='playing'&&t&&lib.value.history[0]?.id!==t.id)lib.track(t,'history');
    if(engine.state==='playing'||engine.state==='paused')saveProgress();
  });
  const update=()=>{setProgress(engine.audio.currentTime||0);setDuration(Number.isFinite(engine.audio.duration)?engine.audio.duration:0)};
  const tick=setInterval(saveProgress,5000), check=setInterval(recheck,90000);
  engine.audio.addEventListener('timeupdate',update);engine.audio.addEventListener('loadedmetadata',update);
  window.addEventListener('online',network);window.addEventListener('offline',network);
  window.addEventListener('pagehide',saveProgress);window.addEventListener('session-expired',expire);
  document.addEventListener('visibilitychange',visibility);
  return()=>{unsub();clearInterval(tick);clearInterval(check);
   engine.audio.removeEventListener('timeupdate',update);engine.audio.removeEventListener('loadedmetadata',update);
   window.removeEventListener('online',network);window.removeEventListener('offline',network);
   window.removeEventListener('pagehide',saveProgress);window.removeEventListener('session-expired',expire);
   document.removeEventListener('visibilitychange',visibility);clients.current.forEach(c=>c.dispose())};
 },[]);
 useEffect(()=>{engine.setVolume(volume)},[volume]);
 useEffect(()=>{engine.setOrder(order)},[order]);
 function volumeChange(value:number){setVolume(value);lib.settings({volume:value})}
 function orderChange(value:PlaybackOrder){setOrder(value);lib.settings({order:value})}
 const source=sources.find(s=>s.id==='poc-owned'&&!prefs.muted.includes(s.id));
 const labSources=sources.filter(s=>!catalogSources.includes(s.id)&&s.enabled&&!prefs.muted.includes(s.id)&&s.supportedPlatforms.includes('local')&&s.supportedActions.includes('musicUrl'));
 const labSource=labSources.find(s=>s.id===labSourceId);
 const labTracks=labSource?.id==='poc-owned'?testTracks:testTracks.slice(0,1);
 const labTrack=labTracks.find(track=>track.id===labTrackId)??testTracks[0];
 async function withClient<T>(fn:(c:SourceClient)=>Promise<T>){const client=new SourceClient();clients.current.add(client);try{return await fn(client)}finally{client.dispose();clients.current.delete(client)}}
 async function resolveAudio(selectedSource:Source,musicInfo:object,mode:PlaybackMode,signal:AbortSignal){return withClient(async client=>{
  signal.throwIfAborted();
  signal.addEventListener('abort',()=>client.dispose(),{once:true});
  await client.load(await scriptText(selectedSource,signal),selectedSource);
  const resolved=await client.request({source:'local',action:'musicUrl',info:{type:null,musicInfo}});
  return (await api('/api/playback/session',{sourceId:selectedSource.id,url:resolved,mode},signal)).url;
 })}
 function queueEntry(selectedSource:Source,track:TestTrack,mode:PlaybackMode):QueueEntry{
  return {
   id:`${selectedSource.id}:${track.id}:${mode}`,
   title:`${track.title} · 测试旋律`,
   artist:`${selectedSource.name} · ${mode.toUpperCase()}`,
   resolve:signal=>resolveAudio(selectedSource,{endpoint:location.origin+track.resolvePath},mode,signal),
  };
 }
 function playSource(selectedSource:Source,track:TestTrack,mode:PlaybackMode){
  const entry=queueEntry(selectedSource,track,mode);
  setError('');
  engine.enqueue(entry);
  void engine.playQueued(entry.id);
 }
 function playTone(){if(source)playSource(source,testTracks[0],playMode)}
 function addSource(selectedSource:Source,next=false){
  engine.enqueue(queueEntry(selectedSource,labTrack,playMode),next);
  setQueueOpen(true);
 }
 function skip(direction:-1|1){
  setError('');
  void engine.skip(direction);
 }
 function togglePlayback(){
  if(state==='playing'){engine.pause();return}
  setError('');
  if(engine.track)void engine.resume();
  else if(engine.queue.length)skip(1);
  else setPage('catalog');
 }
 async function runChecks(){if(running||!source)return;setRunning(true);setResults([]);setPage('evidence');
  const record=async(name:string,fn:()=>Promise<string>)=>{const start=performance.now();try{const detail=await fn();setResults(r=>[...r,{name,status:'passed',ms:performance.now()-start,detail}])}catch(e){setResults(r=>[...r,{name,status:'failed',ms:performance.now()-start,detail:String(e)}])}};
  await record('QuickJS 初始化与 HTTP Bridge',()=>withClient(async c=>{const script=await(await fetch(source.scriptUrl)).text();await c.load(script,source);const value=await c.request({source:'local',action:'musicUrl',info:{musicInfo:{endpoint:`${location.origin}/api/fixtures/resolve`}}});if(value!==`${location.origin}/api/fixtures/tone.wav`)throw new Error('结果不匹配');return 'WASM 内的异步回调已通过同源 Bridge 完成'}));
  await record('宿主对象隔离',()=>withClient(async c=>{const script=demoScript.replace("'isolated'","[typeof window,typeof document,typeof fetch,typeof indexedDB].join(',')");await c.load(script,{...source,sha256:await sha256(script)});const result=await c.request({source:'local',action:'musicUrl',info:{}});if(result!=='undefined,undefined,undefined,undefined')throw new Error(result);return '脚本无法访问 window、document、fetch、IndexedDB'}));
  await record('无限循环中断',()=>withClient(async c=>{const script=demoScript.replace("async () => 'isolated'","async () => {while(true){}}");await c.load(script,{...source,sha256:await sha256(script)});try{await c.request({source:'local',action:'musicUrl',info:{}})}catch(e){if(/interrupt|timeout/i.test(String(e)))return '循环已中断，工作线程已销毁';throw e}throw new Error('未中断')}));
  await record('超时后的新实例恢复',()=>withClient(async c=>{await c.load(demoScript,{...source,sha256:await sha256(demoScript)});if(await c.request({source:'local',action:'musicUrl',info:{}})!=='isolated')throw new Error('恢复失败');return '全新运行时可以继续解析'}));
  await record('Range 字节读取',async()=>{const r=await fetch('/api/fixtures/tone.wav',{headers:{Range:'bytes=44-107'}});const b=await r.arrayBuffer();if(r.status!==206||b.byteLength!==64||!r.headers.get('content-range')?.startsWith('bytes 44-107/'))throw new Error('Range 不符合预期');return '206 / Content-Range / 64 字节均符合预期'});
  setRunning(false);
 }
 const passed=results.filter(r=>r.status==='passed').length;
 if(locked)return <main className="entry-screen"><Empty title="登录已失效" actions={<a className="primary" href="/">重新登录</a>}>为了保护你的收藏，请重新验证身份。</Empty></main>;
 if(!lib.owner)return <main className="entry-screen"><p role="status"><LoaderCircle className="spin"/> 正在连接音乐库…</p></main>;
 return <div className="app-shell">
 <a className="skip-link" href="#main-content" onClick={e=>{e.preventDefault();content.current?.focus()}}>跳到主要内容</a>
 <aside className="sidebar">
  <button className="brand" aria-label="Serverless Music 首页" onClick={()=>setPage('overview')}><span className="brand-mark"><AudioLines size={22}/></span><span>Serverless<strong>Music</strong></span></button>
  <nav aria-label="主导航">
   {navigation.map((group,i)=><div className="nav-group" key={i}><div className="nav-caption">{i===0?'浏览':'收藏库'}</div>
    {group.map(({id,icon:Icon})=><button key={id} className="nav-item" aria-label={pageNames[id]} aria-current={page===id?'page':undefined} onClick={()=>setPage(id)}><Icon size={18}/><span>{pageNames[id]}</span>{id==='lists'&&lib.value.lists.length>0&&<small aria-hidden="true">{lib.value.lists.length}</small>}</button>)}
   </div>)}
  </nav>
  <div className="sidebar-bottom"><div className="nav-caption">偏好</div>
   <button className="nav-item desktop-settings" aria-current={page==='settings'?'page':undefined} onClick={()=>setPage('settings')}><Settings2 size={18}/>设置</button>
   <div className="session-label" title={identity}><Cloud size={16}/><span>{offline?'离线':lib.status}</span></div>
  </div>
 </aside>
 <div className="workspace"><header className="topbar"><div className="topbar-inner">
  <div className="top-title"><AudioLines size={19} className="mobile-brand"/><span>Serverless Music</span></div>
  <button className="top-search" aria-label="快捷搜索" onClick={()=>{setPage('search');requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('#metadata-query')?.focus())}}><Search size={17}/><span>搜索歌曲或歌手</span><kbd>Ctrl K</kbd></button>
  <button className="top-settings icon-button" aria-label="偏好与同步" title="设置" onClick={()=>setPage('settings')}><Settings2 size={20}/></button>
  <button className="mobile-settings icon-button" aria-label="设置" title="设置" onClick={()=>setPage('settings')}><Settings2 size={20}/></button>
 </div></header>
 <nav className="mobile-nav" aria-label="移动主导航">{mobileNavigation.map(({id,icon:Icon,label})=>
  <button key={id} aria-label={pageNames[id]} aria-current={page===id || (id==='lists'&&(page==='favorites'||page==='history')) || (id==='overview'&&page==='catalog')?'page':undefined} onClick={()=>setPage(id)}><Icon size={21}/><span>{label}</span></button>)}</nav>
 <main id="main-content" tabIndex={-1} ref={content} className={page==='lyrics'?'main now-page':'main'} data-page={page}>
 {offline&&<p role="status">离线 · 更改暂存本机，联网后同步</p>}
 {page==='lyrics'&&<><button className="text-button back-link" onClick={()=>setPage(lastPage)}><ArrowLeft size={16}/>收起歌词</button><Lyrics key={currentCode()}/></>}
 {page==='catalog'&&<Catalog/>}
 {(page==='favorites'||page==='lists'||page==='history')&&<>
  <PageHeading tag="YOUR LIBRARY" title="收藏库" description="你收藏的录音、保存的歌单和播放历史。" actions={<button className="secondary" onClick={()=>setPage('import')}><FolderInput size={16}/>导入歌单</button>}/>
  <div className="segments library-nav" aria-label="收藏库分类">{libraryPages.map(id=><a key={id} href={pageUrl(id)} aria-current={page===id?'page':undefined} onClick={e=>{e.preventDefault();setPage(id)}}>{pageNames[id]}</a>)}</div>
  <Lists page={page} browse={()=>setPage('catalog')} importList={()=>setPage('import')}/>
 </>}
 {page==='settings'&&<Preferences sources={sources} logout={()=>void logout()} diagnostics={()=>setPage('sources')}/>}
 {error&&<div className="error-banner" role="alert"><AlertCircle size={17}/>{error}<button onClick={()=>setError('')}>关闭</button></div>}
 {page==='overview'&&<Discover go={setPage}/>}
 {page==='sources'&&<>
 <button className="text-button back-link" onClick={()=>setPage('settings')}><ArrowLeft size={16}/>设置</button>
 <PageHeading tag="ADVANCED / SOURCES" title="音源实验室" description="管理音源优先顺序，或检查沙箱、网络和播放链路。" actions={<button className="secondary" onClick={()=>setPage('evidence')}><FlaskConical size={17}/>验证记录</button>}/>
 <div className="section-heading"><h2>音源</h2><span>{sources.length} 个已注册</span></div>
 <div className="source-grid">{sources.map(s=><section className="source-detail" key={s.id}>
  <div className="source-top"><span className="inline-art"><Radio size={21}/></span><div><h3>{s.name}</h3><p>v{s.version} · {s.license}</p></div><span className="badge">{catalogSources.includes(s.id)?'开放录音':'测试'}</span></div>
  <p>{s.authorization}</p><SourceSettings source={s}/>
  <details className="source-details"><summary>完整性与网络权限</summary><div className="hash">SHA-256 <code>{s.sha256}</code></div><p>{s.allowedHosts.length?s.allowedHosts.map(policy=>policy.host+policy.pathPrefix).join('、'):'固定的同源测试端点'}</p></details>
 </section>)}</div>
 <div className="section-heading"><h2>播放链路</h2></div>
 <div className="panel lab-panel"><div className="lab-pickers">
  <div><span>试听音源</span><Select label="试听音源" value={labSourceId} onChange={setLabSourceId} options={labSources.map(s=>({value:s.id,label:s.name}))}/></div>
  <div><span>试听曲目</span><Select label="试听曲目" value={labTrack.id} onChange={value=>{const t=labTracks.find(t=>t.id===value);if(t)setLabTrackId(t.id)}} options={labTracks.map(t=>({value:t.id,label:t.title}))}/></div>
 </div> <div className="mode-options">{([{id:'direct',title:'Direct',text:'直接读取已批准的音频地址'},{id:'redirect',title:'Redirect',text:'通过短期凭证返回 302 跳转'},{id:'proxy',title:'Proxy',text:'同源流式返回，支持 Range'}] as const).map(m=><button className={playMode===m.id?'selected':''} key={m.id} onClick={()=>setPlayMode(m.id)}><strong>{m.title}</strong><small>{m.text}</small>{playMode===m.id&&<Check size={17}/>}</button>)}</div><p className="hint">自有音源提供两首测试曲。外部源提供《微光》，可验证跨域跳转与代理回源。</p><button className="primary" onClick={()=>{if(labSource)playSource(labSource,labTrack,playMode)}} disabled={!labSource}><Play size={15}/>用 {playMode} 模式试听</button>
 <div className="queue-actions">
  <button className="secondary" disabled={!labSource} onClick={()=>{if(labSource)addSource(labSource)}}>加入队列</button>
  <button className="secondary" disabled={!labSource} onClick={()=>{if(labSource)addSource(labSource,true)}}>下一首播放</button>
 </div></div>
 <div className="sandbox-box panel"><FlaskConical size={24}/><div><h3>在当前浏览器运行诊断</h3><p>检查无限循环中断、隔离性、异步 HTTP 和 Range。</p></div><div className="playlist-actions">
 <button className="secondary" onClick={playTone} disabled={!source}>试听自有音频</button>
 <button className="secondary" onClick={()=>void runChecks()} disabled={!source||running}>运行技术验证 <ArrowUpRight size={15}/></button></div></div></>}
 {page==='search'&&<MusicSearch/>}
 <div hidden={page!=='import'}><PlaylistImport/></div>
 {page==='evidence'&&<>
 <button className="text-button back-link" onClick={()=>setPage('sources')}><ArrowLeft size={16}/>音源实验室</button>
 <PageHeading tag="ADVANCED / DIAGNOSTICS" title="验证记录" description="结果来自当前浏览器。耗时包含网络和浏览器调度，不代表生产 Worker 的 CPU 用量。" actions={<button className="primary" onClick={()=>void runChecks()} disabled={!source||running}>{running?<LoaderCircle className="spin" size={16}/>:<RotateCcw size={16}/>} {running?'正在验证':'重新验证'}</button>}/>
 {results.length>0&&<div className="section-heading"><h2>通过 {passed} / {results.length}</h2><span>{running?'执行中':'本次运行'}</span></div>}
 {(!results.length&&!running)?<Empty title="还没有验证记录" icon={<FlaskConical size={24}/>}>运行检查后，这里会显示每项测试和耗时。</Empty>:
 <div className="results-list panel" aria-live="polite">{results.map((r,i)=><div className="result" key={i}><span className={`result-symbol ${r.status}`}>{r.status==='passed'?<Check size={16}/>:<AlertCircle size={16}/>}</span><div><strong>{r.name}</strong><small>{r.detail}</small></div><code>{Math.round(r.ms)} ms</code></div>)}</div>}
 </>}
 </main></div>
 {queueOpen&&<aside className="player-queue" id="player-queue" aria-label="播放队列" onKeyDown={e=>{if(e.key==='Escape')dismissQueue()}}>
  <div className="queue-heading">
   <h2>播放队列 <small>{engine.queue.length}</small></h2>
   <button className="icon-button" ref={queueClose} aria-label="关闭播放队列" onClick={dismissQueue}><X size={18}/></button>
  </div>
  <div className="queue-settings">
   <div><span>播放顺序</span><Select label="播放顺序" value={order} onChange={value=>orderChange(value as PlaybackOrder)} options={Object.entries(playbackOrders).map(([value,label])=>({value,label}))}/></div>
   <label>音量 <input type="range" min="0" max="1" step=".01" value={volume} onChange={event=>volumeChange(Number(event.target.value))}/></label>
  </div>
  {engine.queue.length===0?<Empty title="队列是空的">在曲目旁选择下一首播放，或播放一张歌单。</Empty>:<ol className="queue-list">
   {engine.queue.map(entry=><li key={entry.id} className={entry.id===engine.track?.id?'current':''}>
    <button className="queue-track" aria-current={entry.id===engine.track?.id?true:undefined} onClick={()=>{setError('');void engine.playQueued(entry.id)}}>
     <strong>{entry.title}</strong><small>{entry.artist}{engine.failures.has(entry.id)?' · 播放失败':''}</small>
    </button>
    <button className="icon-button" aria-label={`移除 ${entry.artist}`} disabled={entry.id===engine.track?.id} onClick={()=>engine.remove(entry.id)}><X size={16}/></button>
   </li>)}
  </ol>}
 </aside>}
 <section className="player-bar" aria-label="音乐播放器">
  <div className="now-playing">
   <button className="mini-cover large" aria-label="查看歌词" title="查看歌词" disabled={!now()} onClick={toggleLyrics}>
    {engine.track?<Art seed={now()?.id??engine.track.id}/>:<Music2 size={21}/>}
   </button>
   <div className="playing-meta"><strong title={engine.track?.title}>{engine.track?.title||'尚未播放'}</strong><small>{state==='blocked'?'点播放继续':engine.track?.artist||'选一首歌开始'}</small>
    {now()&&<span className="player-credit"><Credit id={currentCode()}/></span>}
   </div>
  </div>
  <div className="player-center">
   <div className="player-controls">
    <button className="icon-button" aria-label="上一首" disabled={!engine.canSkip(-1)} onClick={()=>skip(-1)}><SkipBack size={17}/></button>
    <button className="play-button" aria-label={state==='playing'?'暂停':'播放'} onClick={togglePlayback} disabled={state==='resolving'}>
     {state==='resolving'?<LoaderCircle className="spin" size={18}/>:state==='playing'?<Pause size={18} fill="currentColor"/>:<Play size={18} fill="currentColor"/>}
    </button>
    <button className="icon-button" aria-label="下一首" disabled={!engine.canSkip(1)} onClick={()=>skip(1)}><SkipForward size={17}/></button>
    <button ref={queueTrigger} className="icon-button queue-toggle" aria-controls={queueOpen?'player-queue':undefined} aria-expanded={queueOpen} aria-label="播放队列" onClick={()=>queueOpen?dismissQueue():showQueue()}><ListMusic size={19}/></button>
   </div>
   <div className="progress" style={{'--played':duration>0?(Math.min(progress,duration)/duration*100)+'%':'0%'} as React.CSSProperties}><span>{formatTime(progress)}</span><input aria-label="播放进度" aria-valuetext={formatTime(progress)+' / '+formatTime(duration)} disabled={!duration} type="range" min="0" max={duration} step=".1" value={Math.min(progress,duration)} onChange={event=>{engine.seek(Number(event.target.value));setProgress(Number(event.target.value))}}/><span>{formatTime(duration)}</span></div>
  </div>
  <div className="player-extra"><button className="icon-button" aria-label="打开歌词" title="歌词" disabled={!now()} onClick={toggleLyrics}><Mic2 size={18}/></button><Volume2 size={17}/><input aria-label="播放器音量" type="range" min="0" max="1" step=".01" value={volume} onChange={event=>volumeChange(Number(event.target.value))}/></div>
 </section></div>;
}
function formatTime(t:number){return `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`}
createRoot(document.getElementById('root')!).render(<App/>);
