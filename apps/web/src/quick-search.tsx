import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,ArrowUpRight,Play,Search,X} from 'lucide-react';
import {catalog} from '../../../packages/core/src/pilot-track';
import type {Track} from '../../../packages/core/src/index';
import {play} from './playback';
import {Art} from './ui';

const normalize=(value:string)=>value.normalize('NFKC').toLowerCase().trim();
const entries=[...catalog.values()].map(track=>{
 const title=normalize(track.title),key=normalize([track.title,...track.artists,track.isrc,track.album].filter(Boolean).join(' '));
 return {track,title,key};
});
function find(query:string){
 const q=normalize(query);
 if(!q)return [];
 const words=q.split(/\s+/);
 return entries.filter(({key})=>words.every(word=>key.includes(word))).sort((a,b)=>{
  const rank=(e:typeof a)=>e.title===q?0:e.title.startsWith(q)?1:e.title.includes(q)?2:3;
  return rank(a)-rank(b);
 }).slice(0,5).map(entry=>entry.track);
}

export function QuickSearch({locationKey,searchAll}:{locationKey:string;searchAll:(query:string)=>void}){
 const root=useRef<HTMLDivElement>(null);
 const input=useRef<HTMLInputElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const list=useRef<HTMLDivElement>(null);
 const [opened,open]=useState(false);
 const [query,setQuery]=useState('');
 const [active,setActive]=useState(-1);
 const id=useId();
 const matches=useMemo(()=>find(query),[query]);
 const text=query.trim();
 const [mac]=useState(()=>/Mac|iPhone|iPad/.test(navigator.platform));
 function close(focus=false){
  if(focus){
   if(trigger.current?.offsetParent)trigger.current.focus({preventScroll:true});
   else input.current?.focus({preventScroll:true});
  }
  open(false);setActive(-1);
 }
 useEffect(()=>{open(false);setActive(-1)},[locationKey]);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   if(e.isComposing||!(e.metaKey||e.ctrlKey)||e.altKey||e.key.toLowerCase()!=='k')return;
   if(document.querySelector('dialog[open]'))return;
   e.preventDefault();
   open(true);setActive(-1);
   requestAnimationFrame(()=>{input.current?.focus();input.current?.select()});
  };
  document.addEventListener('keydown',key);
  return()=>document.removeEventListener('keydown',key);
 },[]);
 useEffect(()=>{
  if(!opened)return;
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))close()};
  document.addEventListener('pointerdown',outside);
  return()=>document.removeEventListener('pointerdown',outside);
 },[opened]);
 useEffect(()=>{
  if(active>=0)list.current?.children[active]?.scrollIntoView({block:'nearest'});
 },[active]);
 function choose(track:Track){
  play(track);close(true);
 }
 function fullSearch(){
  if(!text)return;
  close();searchAll(text);
 }
 return <div className="quick-search" ref={root} data-open={opened}
  onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close()}}
  onKeyDown={e=>{
   if(e.key==='Escape'&&opened&&!e.nativeEvent.isComposing&&e.keyCode!==229){
    e.preventDefault();e.stopPropagation();
    if(trigger.current?.offsetParent)trigger.current.focus();
    else if(input.current&&document.activeElement!==input.current)input.current.focus();
    close();
   }
  }}>
  <button type="button" ref={trigger} className="icon-button quick-search-trigger" aria-label="快捷搜索" aria-expanded={opened}
   aria-controls={opened?id+'-input':undefined} onClick={()=>{
    open(true);requestAnimationFrame(()=>input.current?.focus());
   }}><Search size={21}/></button>
  <form className="quick-search-bar" role="search" aria-label="快捷搜索" onSubmit={e=>e.preventDefault()}>
   <label className="quick-search-icon" htmlFor={id+'-input'} aria-hidden="true"><Search size={18}/></label>
   <input id={id+'-input'} ref={input} role="combobox" type="text" aria-label="搜索歌曲或歌手" placeholder="搜索歌曲或歌手"
    aria-autocomplete="list" aria-expanded={opened} aria-controls={opened?id+'-list':undefined}
    aria-activedescendant={opened&&active>=0?id+'-item-'+active:undefined} aria-keyshortcuts={mac?'Meta+k':'Control+k'}
    maxLength={100} value={query} spellCheck={false} autoComplete="off" autoCorrect="off" enterKeyHint="search"
    onClick={()=>open(true)} onFocus={()=>open(true)} onChange={e=>{setQuery(e.target.value);open(true);setActive(-1)}}
    onKeyDown={e=>{
     // In IME composition Enter commits the character, not the search.
     if(e.nativeEvent.isComposing||e.keyCode===229)return;
     if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();open(true);
      if(matches.length){
       const dir=e.key==='ArrowDown'?1:-1;
       setActive(i=>i<0?(dir>0?0:matches.length-1):(i+dir+matches.length)%matches.length);
      }
     }else if(e.key==='Enter'){
      e.preventDefault();if(opened&&matches[active])choose(matches[active]);else fullSearch();
     }
    }}/>
   {query?<button type="button" className="icon-button quick-clear" aria-label="清空快捷搜索" onMouseDown={e=>e.preventDefault()}
    onClick={()=>{setQuery('');setActive(-1);input.current?.focus();open(true)}}><X size={16}/></button>:<kbd aria-hidden="true" onClick={()=>input.current?.focus()}>{mac?'⌘ K':'Ctrl K'}</kbd>}
   <button type="button" className="text-button quick-search-cancel" onClick={()=>{trigger.current?.focus();close()}}>取消</button>
  </form>
  {opened&&<div className="quick-results" aria-label="快捷搜索结果">
   <div className="quick-result-heading"><span>开放曲库</span>{matches.length>0&&<span>选择曲目即可播放</span>}</div>
   <div ref={list} className="quick-results-list" role="listbox" id={id+'-list'} aria-label="开放曲库匹配">
    {matches.map((t,i)=><div role="option" aria-selected={i===active} className="quick-result" id={id+'-item-'+i} key={t.id}
     onPointerDown={e=>e.preventDefault()} onMouseMove={()=>setActive(i)}
     onClick={()=>choose(t)}><Art seed={t.id}/><span><strong>{t.title}</strong><small>{t.artists.join(' / ')}</small></span><Play size={17} aria-hidden="true"/></div>)}
   </div>
   <div className="sr-only" role="status">{text?(matches.length?`${matches.length} 个快捷播放结果`:'开放曲库没有匹配'):'请输入曲名、歌手或 ISRC'}</div>
   {!matches.length&&<p className="quick-message">{text?'开放曲库没有匹配，可以继续查平台。':'输入曲名、歌手或 ISRC。'}</p>}
   {text&&<button type="button" className="quick-all" onMouseDown={e=>e.preventDefault()} onClick={fullSearch}>
    <Search size={16}/><span>搜索全部平台 <em>「{text}」</em></span><ArrowUpRight size={16}/>
   </button>}
   {matches.length>0&&<div className="quick-hints"><ArrowUp size={12}/><ArrowDown size={12}/>选择曲目<span>{active<0?'Enter 搜索全部平台':'Enter 播放'}</span></div>}
  </div>}
 </div>;
}
