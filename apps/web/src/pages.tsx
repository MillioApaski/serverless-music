import {useEffect,useMemo,useState,useRef} from 'react';
import {Heart,Plus,Play,Trash2,ListPlus} from 'lucide-react';
import {catalog,credit,pilotPlaylist} from '../../../packages/core/src/pilot-track';
import type {Track,Source} from '../../../packages/core/src/index';
import {collection as lib,clean,type Playlist} from './library';
import {engine,play,code,suggested,playList,currentCode,now,queueId,ranking,restoreQueue} from './playback';
import {parseLyrics} from './lyrics';
import {playlistUrl} from '../../../packages/playlist/src/links';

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
  {lists.length>0&&<select aria-label={'添加到歌单 '+t.title} value="" onChange={e=>{
    const id=e.target.value;
    lib.change({lists:lists.map(l=>l.id===id&&!l.tracks.some(v=>v.id===t.id)?{...l,tracks:[...l.tracks,clean(t)]}:l)});
  }}><option value="">＋歌单</option>{lists.map(l=><option disabled={l.tracks.length>=10000||l.tracks.some(v=>v.id===t.id)} key={l.id} value={l.id}>{l.name}</option>)}</select>}
  {remove&&<button className="icon-button" aria-label={'移除 '+t.title} onClick={remove}><Trash2 size={16}/></button>}
 </div>;
}
export function PlayAll({tracks}:{tracks:Track[]}){
 const matched=tracks.filter(t=>code(t)).length;
 return <div className="playlist-actions">
  <button className="primary" disabled={!matched} onClick={()=>playList(tracks)}><Play size={15}/>播放全部</button>
  <span className="hint">{matched} 首匹配 · {tracks.length-matched} 首未匹配，自动跳过</span>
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
function Tracks({tracks,remove}:{tracks:Track[];remove?:(index:number)=>void}){
 const [scroll,setScroll]=useState(0);
 const h=112,first=Math.max(0,Math.min(tracks.length-12,Math.floor(scroll/h)-3));
 if(!tracks.length)return <p className="hint">这里还没有曲目。去曲库或歌单导入里挑几首吧。</p>;
 return <>
 <PlayAll tracks={tracks}/>
 <div className="virtual-list" onScroll={e=>setScroll(e.currentTarget.scrollTop)}>
  <div style={{height:h*tracks.length,position:'relative'}}>
   {tracks.slice(first,first+16).map((t,i)=>{
    const key=code(t);
    return <div key={first+i} className="library-row" style={{top:(first+i)*h,height:h}}>
      <div><strong>{t.title}</strong><small>{t.artists.join(' / ')} · {t.album}{key&&<Credit id={key}/>}</small></div>
      <QueueActions track={t} remove={remove?()=>remove(first+i):undefined}/>
    </div>;
   })}
  </div>
 </div></>;
}
export function Catalog({featured=false}:{featured?:boolean}){
 const [query,setQuery]=useState('');
 const tracks=useMemo(()=>featured?[pilotPlaylist.tracks[0],pilotPlaylist.tracks[2],pilotPlaylist.tracks[3],catalog.get('helix-1')!]:
   [...catalog.values()].filter(t=>[t.title,t.isrc,t.album,...t.artists].join(' ').toLowerCase().includes(query.toLowerCase())),[featured,query]);
 return <section>
  <div className="section-heading"><h2>{featured?'今日选曲':'开放曲库'}</h2><span>{tracks.length} 首 · 按原录音播放</span></div>
  {!featured&&<input className="field" aria-label="搜索开放曲库" placeholder="曲名、作者或 ISRC" value={query} onChange={e=>setQuery(e.target.value)}/>}
  <Tracks tracks={tracks}/>
 </section>;
}
export function Lists({page}:{page:'history'|'favorites'|'lists'}){
 const {lists,history,favorites}=lib.value;
 const [id,setId]=useState('');
 const [name,setName]=useState('');
 const current=lists.find(v=>v.id===id);
 function patch(changes:Partial<Playlist>){lib.change({lists:lists.map(v=>v.id===id?{...v,...changes}:v)})}
 if(page!=='lists')return <><h1 className="page-title">{page==='history'?'最近播放':'我的收藏'}</h1>
 {page==='history'&&history.length>0&&<button className="secondary" onClick={()=>{if(confirm('清空最近播放记录？'))lib.change({history:[]})}}>清空记录</button>}
 <Tracks tracks={page==='history'?history:favorites}/></>;
 return <><h1 className="page-title">我的歌单</h1>
 <form className="playlist-actions" onSubmit={e=>{
  e.preventDefault();if(!name.trim())return;
  const key=crypto.randomUUID();
  lib.change({lists:[{id:key,name:name.trim(),tracks:[]},...lists]});setName('');setId(key);
 }}><input className="field" placeholder="新歌单名称" aria-label="新歌单名称" maxLength={200} value={name} onChange={e=>setName(e.target.value)}/>
 <button className="primary" disabled={!name.trim()}>新建歌单</button></form>
 <div className="playlist-actions">{lists.map(l=><button className={l.id===id?'primary':'secondary'} key={l.id} onClick={()=>setId(l.id)}>{l.name} · {l.tracks.length}</button>)}</div>
 {!current?<p className="hint">新建一个歌单，或从上方选择要编辑的歌单。</p>:<>
  <div className="section-heading"><h2>{current.name}</h2></div>
  <div className="playlist-actions">
   {current.source&&<a href={playlistUrl(current.source.platform,current.source.id)} rel="noreferrer" target="_blank">原歌单</a>}
   <button className="secondary" onClick={()=>{const n=prompt('歌单名称',current.name)?.trim();if(n)patch({name:n.slice(0,200)})}}>重命名</button>
   <button className="secondary" onClick={()=>{if(confirm('删除歌单《'+current.name+'》？'))lib.change({lists:lists.filter(l=>l.id!==id)})}}>删除歌单</button>
  </div>
  <Tracks key={id} tracks={current.tracks} remove={i=>patch({tracks:current.tracks.filter((_,j)=>i!==j)})}/>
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
 useEffect(()=>active.current?.scrollIntoView({block:'center',behavior:slow?'instant':'smooth'}),[index,slow]);
 if(!track)return <p className="hint">请先选择开放曲库的录音。</p>;
 return <section className="lyrics">
  <h1>{track.title}</h1><p>{track.artists.join(' / ')}<Credit id={key}/></p>
  <div className="lyric-lines">
  {!lines.length&&<p>这首没有附带歌词，可以添加你有权使用的歌词。</p>}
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
  </details>
 </section>;
}
export function Preferences({sources,logout}:{sources:Source[];logout:()=>void}){
 const s=lib.value.settings;
 const [note,setNote]=useState('');
 return <section className="preferences">
  <h1 className="page-title">设置</h1>
  <label>外观<select value={s.theme} onChange={e=>lib.settings({theme:e.target.value as typeof s.theme})}>
   <option value="auto">跟随系统</option><option value="light">浅色</option><option value="dark">深色</option>
  </select></label>
  <label>简化歌词动画<input type="checkbox" checked={s.lowPower} onChange={e=>lib.settings({lowPower:e.target.checked})}/></label>
  <label>优先音质<select value={s.quality} onChange={e=>lib.settings({quality:e.target.value})}>
   <option value="auto">自动</option><option value="original">原始文件</option><option value="192k">192 kbps</option>
  </select></label>
  <label>首选音源<select value={s.preferred} onChange={e=>lib.settings({preferred:e.target.value})}>
   <option value="">自动换源</option>{sources.filter(v=>v.supportedQualities.length).map(v=><option value={v.id} key={v.id}>{v.name}</option>)}
  </select></label>
  <h2>同步与备份</h2><p role="status">{lib.status} {note}</p>
  {lib.conflict&&<div className="playlist-actions">
   <button className="secondary" onClick={()=>{lib.export();lib.resolve(false)}}>先备份，再用云端版</button>
   <button className="secondary" onClick={()=>{if(confirm('以本机版替换云端资料？'))lib.resolve(true)}}>保留本机版</button>
  </div>}
  <div className="playlist-actions">
   <button className="secondary" onClick={()=>void lib.sync()}>立即同步</button>
   <button className="secondary" onClick={()=>lib.export()}>导出完整备份</button>
  </div>
  <label>从备份恢复<input type="file" accept=".json" onChange={async e=>{
   const file=e.target.files?.[0];if(!file||!confirm('备份将替换当前资料库，继续？'))return;
   try{await lib.restore(file);restoreQueue();setNote('已恢复')}catch{setNote('无法恢复，检查备份格式')}
  }}/></label>
  <button className="secondary" onClick={logout}>清除此账号缓存并退出</button>
  <h2>关于 Serverless Music</h2>
  <p>公开平台只提供元数据。开放录音使用原文件，不转码、不代替不同版本。切换音源不会把相似歌曲当作同一首。音质以实际录音为准。</p>
  <p>Kevin MacLeod / incompetech.com · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>；SoundHelix Song 1–7 · T. Schürger / <a href="https://www.soundhelix.com/audio-examples">SoundHelix</a>。</p>
 </section>;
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
