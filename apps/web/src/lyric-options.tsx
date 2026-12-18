import {useEffect,useId,useRef,useState} from 'react';
import {Clock3,Ellipsis,FilePenLine,X} from 'lucide-react';
import {collection as lib} from './library';
import {FilePick} from './ui';

const choices=[
 {id:'text',label:'编辑歌词',icon:FilePenLine},
 {id:'timing',label:'调整歌词时间',icon:Clock3},
] as const;
type Mode=(typeof choices)[number]['id'];
const maxLength=180000;

function LyricDialog({mode,recording,trackName,dismiss}:{mode:Mode;recording:string;trackName:string;dismiss:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const field=useRef<HTMLTextAreaElement|HTMLInputElement>(null);
 const [draft,setDraft]=useState(lib.value.lyrics[recording]??'');
 const [offset,setOffset]=useState(String(lib.value.offsets[recording]??0));
 const [error,setError]=useState('');
 const fileGeneration=useRef(0);
 const id=useId();
 const editing=mode==='text';
 useEffect(()=>{
  dialog.current?.showModal();field.current?.focus();
  return()=>{fileGeneration.current++};
 },[]);
 async function readFile(file:File){
  const generation=++fileGeneration.current;
  setError('');
  if(file.size>maxLength*4){setError('歌词文件太大');return}
  try{
   const value=(await file.text()).replace(/^\uFEFF/,'');
   if(generation!==fileGeneration.current)return;
   if(value.length>maxLength){setError('歌词最多 18 万个字符');return}
   setDraft(value);
  }catch{
   if(generation===fileGeneration.current)setError('无法读取歌词文件');
  }
 }
 return <dialog ref={dialog} className="lyric-dialog" aria-labelledby={id} aria-describedby={id+'-description'}
  onCancel={e=>{e.preventDefault();dismiss()}} onClick={e=>{if(e.target===e.currentTarget)dismiss()}}>
  <form className="lyric-dialog-inner" onSubmit={e=>{
   e.preventDefault();
   if(editing)lib.change({lyrics:{...lib.value.lyrics,[recording]:draft}});
   else{
    const delay=offset===''?0:Number(offset);
    if(!Number.isSafeInteger(delay)){setError('请输入整数毫秒');return}
    lib.change({offsets:{...lib.value.offsets,[recording]:delay}});
   }
   dismiss();
  }}>
   <header className="lyric-dialog-header"><div><h3 id={id}>{editing?'编辑歌词':'调整歌词时间'}</h3>
    <p id={id+'-description'}>{trackName}</p></div>
    <button type="button" className="icon-button" aria-label="关闭歌词操作" onClick={dismiss}><X size={20}/></button>
   </header>
   {editing?<div className="lyric-form-field">
    <label htmlFor={id+'-text'}>录音歌词</label>
    <p className="hint">支持普通文本、LRC、TTML。LRC 翻译和罗马音可用 | 分隔。</p>
    <textarea id={id+'-text'} ref={el=>{field.current=el}} maxLength={maxLength} rows={7}
     placeholder="[00:05.00]原文|翻译|罗马音" value={draft} onChange={e=>{fileGeneration.current++;setDraft(e.target.value);setError('')}}/>
    <FilePick label="载入歌词文件" accept=".lrc,.ttml,.txt,text/plain" onFile={file=>void readFile(file)}/>
   </div>:<div className="lyric-form-field timing-form">
    <label htmlFor={id+'-time'}>提前（毫秒）</label>
    <input id={id+'-time'} ref={el=>{field.current=el}} className="field" type="number" step="1" value={offset}
     onChange={e=>{setOffset(e.target.value);setError('')}}/>
    <p className="hint">正数提前，负数延后。只影响当前录音。</p>
    <button type="button" className="text-button" onClick={()=>{setOffset('0');setError('')}}>恢复为 0</button>
   </div>}
   {error&&<p className="lyric-error" role="alert">{error}</p>}
   <footer className="lyric-dialog-actions"><button type="button" className="secondary" onClick={dismiss}>取消</button>
    <button className="primary">{editing?'保存歌词':'保存时间偏移'}</button></footer>
  </form>
 </dialog>;
}

export function LyricOptions({recording,trackName}:{recording:string;trackName:string}){
 const root=useRef<HTMLDivElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const menu=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false);
 const [mode,setMode]=useState<Mode|null>(null);
 const id=useId();
 function start(last=false){
  setOpen(true);
  requestAnimationFrame(()=>{
   const items=menu.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]');
   items?.[last?items.length-1:0]?.focus();
  });
 }
 function close(focus=false){
  setOpen(false);if(focus)trigger.current?.focus();
 }
 function dismiss(){
  setMode(null);requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));
 }
 useEffect(()=>{
  if(!open)return;
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false)};
  document.addEventListener('pointerdown',outside);
  return()=>document.removeEventListener('pointerdown',outside);
 },[open]);
 return <div className="lyric-options" ref={root}
  onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close()}}>
  <button type="button" ref={trigger} className="icon-button lyric-options-trigger"
   aria-label="歌词选项" title="歌词选项" aria-haspopup="menu" aria-expanded={open} aria-controls={open?id:undefined}
   onClick={()=>open?close():start()}
   onKeyDown={e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();start(e.key==='ArrowUp')}
    if(e.key==='Escape'&&open){e.preventDefault();close(true)}
   }}><Ellipsis size={22}/></button>
  {open&&<div className="lyric-menu" id={id} ref={menu} role="menu" aria-label="歌词操作" onKeyDown={e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return}
   if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
   const items=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitem]'));
   if(!items.length)return;
   const index=items.indexOf(document.activeElement as HTMLButtonElement);
   const i=e.key==='Home'?0:e.key==='End'?items.length-1:(index+items.length+(e.key==='ArrowDown'?1:-1))%items.length;
   e.preventDefault();items[i].focus();
  }}>
   {choices.map(({id:action,label,icon:Icon})=><button key={action} type="button" tabIndex={-1} role="menuitem"
    onClick={()=>{close();setMode(action)}}><Icon size={17}/>{label}</button>)}
  </div>}
  {mode&&<LyricDialog mode={mode} recording={recording} trackName={trackName} dismiss={dismiss}/>}
 </div>;
}
