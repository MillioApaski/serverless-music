import {useEffect,useMemo,useState,useRef} from 'react';
import {Heart,Plus,Play,Trash2,ListPlus,Search,History,Library,FolderInput,Radio,ArrowRight,Download,RefreshCw,Music2,Palette,Volume2,Cloud,ArrowLeft,PenLine,X} from 'lucide-react';
import {catalog,credit} from '../../../packages/core/src/pilot-track';
import type {Track,Source} from '../../../packages/core/src/index';
import {collection as lib,clean,type Playlist} from './library';
import {engine,play,code,suggested,playList,currentCode,now,queueId,ranking,restoreQueue} from './playback';
import {parseLyrics} from './lyrics';
import {playlistUrl} from '../../../packages/playlist/src/links';
import {Art,Empty,FilePick,PageHeading,Select} from './ui';

export function Credit({id}:{id:string}){
 const c=credit(id);
 return <> · <a href={c.work} target="_blank" rel="noreferrer">原曲</a> · <a href={c.license} target="_blank" rel="noreferrer">{c.label}</a></>;
}
export function QueueActions({track:t,remove}:{track:Track;remove?:()=>void}){
 const key=code(t),candidate=key?undefined:suggested(t);
 const liked=lib.value.favorites.some(item=>item.id===t.id);
 const lists=lib.value.lists;
 return <div className="track-buttons">
  {key?<><button className="icon-button" aria-label={'试听 '+t.title} onClick={()=>play(t)}><Play size={16}/></button>
   <button className="icon-button" aria-label={'下一首播放 '+t.title} onClick={()=>play(t,'next')}><ListPlus size={16}/></button>
   {engine.failures.has(queueId(key))&&<small className="failed">播放失败</small>}</>:
   candidate?<button className="secondary" onClick={()=>{
    if(confirm('确认是同一录音？'+candidate.title+' · '+candidate.artists.join(' / ')+' · '+candidate.album+' '+(candidate.duration??'')+'s'))
      lib.change({links:{...lib.value.links,[t.id]:candidate.id}});
   }}>核对版本</button>:<small>未匹配</small>}
  {lib.value.links[t.id]?.startsWith?.('local:')&&<button className="secondary" onClick={()=>{const links={...lib.value.links};delete links[t.id];lib.change({links})}}>取消匹配</button>}
  <button className="icon-button" aria-label={(liked?'取消收藏 ':'收藏 ')+t.title} aria-pressed={liked} onClick={()=>lib.track(t,'favorites')}><Heart size={16} fill={liked?'currentColor':'none'}/></button>
  {lists.length>0&&<Select compact label={'添加到歌单 '+t.title} value="" options={[
    {value:'',label:'加入歌单',disabled:true},
    ...lists.map(l=>({value:l.id,label:l.name,disabled:l.tracks.length>=10000||l.tracks.some(v=>v.id===t.id)})),
   ]} onChange={id=>{
    lib.change({lists:lists.map(l=>l.id===id&&!l.tracks.some(v=>v.id===t.id)?{...l,tracks:[...l.tracks,clean(t)]}:l)});
   }}/>}
  {remove&&<button className="icon-button" aria-label={'移除 '+t.title} onClick={remove}><Trash2 size={16}/></button>}
 </div>;
}
export function PlayAll({tracks}:{tracks:Track[]}){
 const matched=tracks.filter(t=>code(t)).length;
 return <div className="playlist-actions">
  <button className="primary" disabled={!matched} onClick={()=>playList(tracks)}><Play size={15} fill="currentColor"/>播放全部</button>
  <span className="hint">{matched} 首可播放{matched<tracks.length&&` · ${tracks.length-matched} 首未匹配，自动跳过`}</span>
 </div>;
}
export function SaveList({name,tracks,source}:Omit<Playlist,'id'>){
 const [saved,setSaved]=useState('');
 return <button className="secondary" disabled={!lib.owner||!tracks.length} onClick={()=>{
   const id=crypto.randomUUID();
   lib.change({lists:[{id,name:name.slice(0,200),tracks:tracks.map(clean),source},...lib.value.lists]});
   setSaved(id);
 }}><Plus size={15}/>{lib.value.lists.some(l=>l.id===saved&&l.name===name)?'已保存 · 再存一份':'保存到我的歌单'}</button>;
}
export function TrackInfo({track:t}:{track:Track}){
 const key=code(t);
 return <div className="track-info"><strong title={t.title}>{t.title}</strong><small className="track-byline">{t.artists.join(' / ')}{t.album&&` · ${t.album}`}{key&&<Credit id={key}/>}</small></div>;
}
function Duration({value}:{value?:number}){
 if(!value)return <span className="track-duration">—</span>;
 return <span className="track-duration">{Math.floor(value/60)}:{String(Math.floor(value%60)).padStart(2,'0')}</span>;
}
function TrackRow({track:t,index,remove}:{track:Track;index:number;remove?:()=>void}){
 const active=code(t)&&queueId(code(t)!)===engine.track?.id;
 return <>
  <span className="track-number">{String(index+1).padStart(2,'0')}</span><Art seed={t.id}/>
  <TrackInfo track={t}/><Duration value={t.duration}/>
  <QueueActions track={t} remove={remove}/>
  {active&&<span className="sr-only">当前曲目</span>}
 </>;
}
function Tracks({tracks,remove}:{tracks:Track[];remove?:(index:number)=>void}){
 const [windowStart,setWindowStart]=useState(0);
 const [line,setLine]=useState(()=>matchMedia('(max-width: 600px)').matches?82:63);
 const frame=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const q=matchMedia('(max-width: 600px)');
  const sync=()=>{setLine(q.matches?82:63);setWindowStart(0);if(frame.current)frame.current.scrollTop=0};
  q.addEventListener('change',sync);return()=>q.removeEventListener('change',sync);
 },[]);
 useEffect(()=>{setWindowStart(0);if(frame.current)frame.current.scrollTop=0},[tracks]);
 if(!tracks.length)return null;
 const virtual=tracks.length>32;
 const first=virtual?Math.max(0,Math.min(tracks.length-16,Math.floor(windowStart/line)-4)):0;
 return <>
  <div className="track-toolbar"><PlayAll tracks={tracks}/></div>
  <div className="track-table-header" aria-hidden="true"><span>#</span><span>曲目</span><span>时长</span></div>
  <div ref={frame} className={virtual?'virtual-list':'short-list'} role="region" aria-label="曲目列表" tabIndex={virtual?0:undefined}
   onScroll={virtual?e=>setWindowStart(e.currentTarget.scrollTop):undefined}>
   <div role="list" style={virtual?{height:line*tracks.length,position:'relative'}:undefined}>
    {(virtual?tracks.slice(first,first+22):tracks).map((t,i)=><div role="listitem" aria-posinset={first+i+1} aria-setsize={tracks.length}
     key={t.id+'-'+(first+i)} className={'library-row'+(code(t)&&queueId(code(t)!)===engine.track?.id?' active-track':'')}
     style={virtual?{position:'absolute',top:(first+i)*line,height:line}:undefined}>
     <TrackRow track={t} index={first+i} remove={remove?()=>remove(first+i):undefined}/>
    </div>)}
   </div>
  </div>
 </>;
}
export function Catalog(){
 const [query,setQuery]=useState('');
 const [source,setSource]=useState('');
 const tracks=useMemo(()=>[...catalog.values()].filter(t=>(!source||t.album===source)&&
  [t.title,t.isrc,t.album,...t.artists].join(' ').toLowerCase().includes(query.trim().toLowerCase())),[source,query]);
 return <>
  <PageHeading tag="OPEN RECORDINGS" title="开放曲库" description="搜索可以直接播放的原始录音。来源和许可随曲目显示。"/>
  <div className="catalog-search">
   <label className="query-field"><Search size={18}/><input aria-label="搜索开放曲库" placeholder="曲名、作者或 ISRC" value={query} onChange={e=>setQuery(e.target.value)}/>
    {query&&<button className="icon-button" aria-label="清空曲库搜索" onClick={()=>setQuery('')}><X size={17}/></button>}</label>
   <Select label="按来源筛选" value={source} onChange={setSource} options={[{value:'',label:'全部来源'},...['Incompetech','SoundHelix'].map(value=>({value,label:value}))]}/>
  </div>
  {tracks.length?<Tracks tracks={tracks}/>:<Empty title="没有找到曲目" icon={<Search size={24}/>} actions={<button className="secondary" onClick={()=>{setQuery('');setSource('')}}>清除筛选</button>}>试试完整曲名、作者，或选择其他来源。</Empty>}
 </>;
}
export function Lists({page,browse,importList}:{page:'history'|'favorites'|'lists';browse:()=>void;importList:()=>void}){
 const {lists,history,favorites}=lib.value;
 const [id,setId]=useState('');
 const [name,setName]=useState('');
 const [editing,setEditing]=useState<'create'|'rename'|null>(null);
 const current=lists.find(v=>v.id===id);
 function patch(changes:Partial<Playlist>){lib.change({lists:lists.map(v=>v.id===id?{...v,...changes}:v)})}
 if(page!=='lists'){
  const tracks=page==='history'?history:favorites;
  return <>
   <div className="section-heading"><h2>{page==='history'?'最近播放':'我的收藏'}</h2>
    {page==='history'&&history.length>0&&<button className="secondary" onClick={()=>{if(confirm('清空最近播放记录？'))lib.change({history:[]})}}>清空记录</button>}</div>
   {tracks.length?<Tracks tracks={tracks}/>:<Empty title={page==='history'?'还没有播放记录':'还没有收藏'} icon={page==='history'?<History size={24}/>:<Heart size={24}/>}
    actions={<button className="secondary" onClick={browse}>浏览开放曲库 <ArrowRight size={15}/></button>}>{page==='history'?'听过的歌曲会自动出现在这里。':'点曲目旁的爱心，把喜欢的歌留在这里。'}</Empty>}
  </>;
 }
 return <>
  <div className="section-heading"><h2>{current?current.name:'我的歌单'}</h2>
   {current?<button className="text-button" onClick={()=>{setId('');setEditing(null)}}><ArrowLeft size={16}/>全部歌单</button>:
   <button className="primary" onClick={()=>{setName('');setEditing('create')}}><Plus size={17}/>新建歌单</button>}
  </div>
  {editing&&<form className="playlist-actions inline-edit" onSubmit={e=>{
    e.preventDefault();if(!name.trim())return;
    if(editing==='rename')patch({name:name.trim()});
    else{const key=crypto.randomUUID();lib.change({lists:[{id:key,name:name.trim(),tracks:[]},...lists]});setId(key)}
    setEditing(null);
   }}><input autoFocus className="field" placeholder="输入歌单名称" aria-label="歌单名称" maxLength={200} value={name} onChange={e=>setName(e.target.value)}/>
   <button className="primary" disabled={!name.trim()}>{editing==='rename'?'保存名称':'创建歌单'}</button>
   <button className="secondary" type="button" onClick={()=>setEditing(null)}>取消</button></form>}
  {!current?(lists.length>0?<div className="saved-grid">{lists.map(l=><button className="saved-card" key={l.id} onClick={()=>{setId(l.id);setEditing(null)}}>
   <Art seed={l.name}/><span><strong>{l.name}</strong><small>{l.tracks.length} 首</small></span><ArrowRight size={16}/>
  </button>)}</div>:<Empty title="还没有歌单" icon={<Library size={24}/>} actions={<button className="secondary" onClick={importList}><FolderInput size={16}/>导入已有歌单</button>}>新建歌单收集喜欢的曲目，也可以从其他音乐平台迁移。</Empty>):<>
   <div className="playlist-actions">
    {current.source&&<a className="secondary" href={playlistUrl(current.source.platform,current.source.id)} rel="noreferrer" target="_blank">原歌单</a>}
    <button className="secondary" onClick={()=>{setName(current.name);setEditing('rename')}}><PenLine size={15}/>重命名</button>
    <button className="secondary danger" onClick={()=>{if(confirm('删除歌单《'+current.name+'》？')){lib.change({lists:lists.filter(l=>l.id!==id)});setEditing(null);setId('')}}}><Trash2 size={15}/>删除歌单</button>
   </div>
   {current.tracks.length?<Tracks key={id} tracks={current.tracks} remove={i=>patch({tracks:current.tracks.filter((_,j)=>i!==j)})}/>:
    <Empty title="这张歌单还没有曲目" icon={<Music2 size={24}/>} actions={<button className="secondary" onClick={browse}>去找歌</button>}>在曲目旁选择「加入歌单」，就可以把它加到这里。</Empty>}
  </>}
 </>;
}

export function Lyrics(){
 const key=currentCode(),track=now();
 const [draft,setDraft]=useState(lib.value.lyrics[key]??'');
 const offset=lib.value.offsets[key]??0;
 const slow=lib.value.settings.lowPower;
 const lines=useMemo(()=>parseLyrics(lib.value.lyrics[key]??''),[key,lib.value.lyrics[key]]);
 const [second,setSecond]=useState(0);
 const active=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
   const id=setInterval(()=>setSecond(engine.audio.currentTime+offset/1000),slow?400:80);
   return ()=>clearInterval(id);
 },[offset,slow]);
 let index=-1;
 for(let i=0;i<lines.length&&lines[i].at<=second;i++)if(lines[i].at>=0)index=i;
 useEffect(()=>{active.current?.scrollIntoView({block:'center',behavior:slow?'instant':'smooth'});},[index,slow]);
 if(!track)return <Empty title="没有正在播放的录音">从开放曲库播放一首歌再查看歌词。</Empty>;
 return <section className="lyrics">
  <div className="lyric-cover">
   <Art seed={track.id}/><div><div className="eyebrow">NOW PLAYING</div><h1>{track.title}</h1>
   <p>{track.artists.join(' / ')}<Credit id={key}/></p></div>
  </div>
  <div className="lyrics-content"><h2>歌词</h2><div className="lyric-lines" data-empty={!lines.length}>
  {!lines.length&&<p>没有附带歌词。可在下方添加你有权使用的歌词文件内容。</p>}
  {lines.map((l,i)=><button key={i} ref={i===index?active:null} className={i===index?'active':''} disabled={l.at<0}
    onClick={()=>engine.seek(Math.max(0,l.at-offset/1000))}>
    {!slow&&l.words.length&&i===index?l.words.map((word,j)=><span key={j} className={word.at<=second?'lit':''}>{word.text}</span>):l.text}
    <small>{l.translation}</small><small>{l.roman}</small>
  </button>)}
  </div>
  <details open={!lines.length}><summary>编辑歌词与时间偏移</summary>
   <textarea aria-label="录音歌词" maxLength={180000} rows={6} placeholder="[00:05.00]原文|翻译|罗马音，或粘贴 TTML、普通文本" value={draft} onChange={e=>setDraft(e.target.value)}/>
   <button className="secondary" onClick={()=>lib.change({lyrics:{...lib.value.lyrics,[key]:draft}})}>保存歌词</button>
   <label>提前（毫秒）<input className="field" type="number" value={offset} step={100} onChange={e=>lib.change({offsets:{...lib.value.offsets,[key]:Number(e.target.value)}})}/></label>
  </details></div>
 </section>;
}
function Setting({name,detail,children}:{name:string;detail?:string;children:React.ReactNode}){
 return <div className="setting"><div><strong>{name}</strong>{detail&&<small>{detail}</small>}</div><div className="setting-control">{children}</div></div>;
}
export function Preferences({sources,logout,diagnostics}:{sources:Source[];logout:()=>void;diagnostics:()=>void}){
 const s=lib.value.settings;
 const [note,setNote]=useState('');
 return <>
  <PageHeading tag="PREFERENCES" title="设置" description="调整音乐播放器和资料库的使用方式。"/>
  <div className="preferences">
   <section className="panel preferences-card">
    <div className="settings-heading"><Palette size={19}/><h2>外观</h2></div>
    <Setting name="主题" detail="适用于所有页面和播放器">
     <Select label="外观" value={s.theme} onChange={value=>lib.settings({theme:value as typeof s.theme})}
      options={[{value:'auto',label:'跟随系统'},{value:'light',label:'浅色'},{value:'dark',label:'深色'}]}/>
    </Setting>
    <Setting name="简化歌词动画" detail="关闭逐字高亮，减少重绘">
     <button type="button" className="switch" role="switch" aria-label="简化歌词动画" aria-checked={s.lowPower} onClick={()=>lib.settings({lowPower:!s.lowPower})}><span/></button>
    </Setting>
   </section>
   <section className="panel preferences-card">
    <div className="settings-heading"><Volume2 size={19}/><h2>播放</h2></div>
    <Setting name="优先音质" detail="实际音质以录音为准">
     <Select label="优先音质" value={s.quality} onChange={quality=>lib.settings({quality})} options={[{value:'auto',label:'自动'},{value:'original',label:'原始文件'},{value:'192k',label:'192 kbps'}]}/>
    </Setting>
    <Setting name="首选音源" detail="失败时切换可用线路">
     <Select label="首选音源" value={s.preferred} onChange={preferred=>lib.settings({preferred})}
      options={[{value:'',label:'自动换源'},...sources.filter(v=>v.supportedQualities.length).map(v=>({value:v.id,label:v.name}))]}/>
    </Setting>
   </section>
   <section className="panel preferences-card storage-card">
    <div className="settings-heading"><Cloud size={19}/><h2>同步与备份</h2><span className="badge" role="status">{lib.status}</span></div>
    {lib.conflict&&<div className="notice"><p>本机与云端有不同的修改。选择要保留的一份。</p><div className="playlist-actions">
     <button className="secondary" onClick={()=>{lib.export();lib.resolve(false)}}>先备份，再用云端版</button>
     <button className="secondary" onClick={()=>{if(confirm('以本机版替换云端资料？'))lib.resolve(true)}}>保留本机版</button>
    </div></div>}
    <div className="storage-actions">
     <div><strong>保存副本</strong><small>备份歌单、收藏、歌词和播放位置。</small><div className="playlist-actions">
      <button className="secondary" onClick={()=>void lib.sync()}><RefreshCw size={15}/>立即同步</button>
      <button className="secondary" onClick={()=>lib.export()}><Download size={15}/>导出完整备份</button>
     </div></div>
     <div><strong>恢复资料库</strong><small>用之前导出的 JSON 替换当前资料库。</small>
      <FilePick label="从备份恢复" accept=".json,application/json" onFile={async file=>{
       if(!confirm('备份将替换当前资料库，继续？'))return;
       try{await lib.restore(file);restoreQueue();setNote('已恢复')}catch{setNote('无法恢复，检查备份格式')}
      }}/>
      {note&&<p className="hint" role="status">{note}</p>}
     </div>
    </div>
   </section>
   <section className="panel preferences-card extras-card">
    <div className="settings-heading"><Radio size={19}/><h2>高级与账号</h2></div>
    <Setting name="音源与诊断" detail="启停、优先级、沙箱与网络检查"><button className="secondary" onClick={diagnostics}>音源实验室 <ArrowRight size={16}/></button></Setting>
    <Setting name="退出登录" detail="只清除本设备上的本账号缓存"><button className="secondary danger" onClick={logout}>清除此账号缓存并退出</button></Setting>
    <details className="about"><summary>关于 Serverless Music 与音乐授权</summary>
     <p>公开平台提供元数据。开放录音使用原始文件，不转码，也不使用不同版本替代。</p>
     <p>Kevin MacLeod / incompetech.com · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>；SoundHelix Song 1–7 · T. Schürger / <a href="https://www.soundhelix.com/audio-examples">SoundHelix</a>。</p>
    </details>
   </section>
  </div>
 </>;
}
export function SourceSettings({source:s}:{source:Source}){
 const settings=lib.value.settings;
 const muted=settings.muted.includes(s.id);
 const stats=ranking.stats.get(s.id);
 return <div className="playlist-actions">
  <label><input type="checkbox" checked={!muted} onChange={()=>lib.settings({muted:muted?settings.muted.filter(id=>id!==s.id):[...settings.muted,s.id]})}/> 启用</label>
  <label>优先级 <input className="field" type="number" min={0} max={100} value={settings.priority[s.id]??s.priority}
   onChange={e=>lib.settings({priority:{...settings.priority,[s.id]:Math.max(0,Math.min(100,Number(e.target.value)))}})}/></label>
  <span className="hint">{s.healthStatus} · {s.checkedAt?new Date(s.checkedAt).toLocaleString():'暂无检测'} {stats&&('本次成功 '+stats.ok+' / 失败 '+stats.bad+(Date.now()<stats.until?' · 冷却中':''))}</span>
 </div>;
}
