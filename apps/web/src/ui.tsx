import {useEffect,useId,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Check,ChevronDown,Disc3,Upload} from 'lucide-react';

export function PageHeading({tag,title,description,actions}:{tag:string;title:string;description?:string;actions?:ReactNode}){
 return <div className="page-heading"><div><div className="eyebrow">{tag}</div><h1 className="page-title">{title}</h1>
  {description&&<p className="page-intro">{description}</p>}</div>{actions&&<div className="heading-actions">{actions}</div>}</div>;
}
export function Empty({title,children,actions,icon=<Disc3 size={24}/>}:{title:string;children:ReactNode;actions?:ReactNode;icon?:ReactNode}){
 return <div className="empty-state"><span className="empty-icon">{icon}</span><div><h3>{title}</h3><p>{children}</p></div>{actions&&<div className="empty-actions">{actions}</div>}</div>;
}
export function FilePick({label,accept,onFile}:{label:string;accept:string;onFile:(f:File)=>void}){
 const input=useRef<HTMLInputElement>(null);
 const [filename,setFilename]=useState('');
 return <div className="file-picker"><input hidden ref={input} aria-label={label} tabIndex={-1} type="file" accept={accept}
  onChange={e=>{const f=e.currentTarget.files?.[0];if(!f)return;setFilename(f.name);e.currentTarget.value='';onFile(f)}}/>
  <button type="button" className="secondary" aria-label={label+'…'} onClick={()=>input.current?.click()}><Upload size={16}/>{label}</button>
  {filename&&<span className="hint file-name" title={filename}>{filename}</span>}
 </div>;
}
type Item={value:string;label:string;disabled?:boolean};
export function Select({label,value,options,onChange,disabled=false,compact=false}:{label:string;value:string;options:Item[];onChange:(value:string)=>void;disabled?:boolean;compact?:boolean}){
 const id=useId();
 const trigger=useRef<HTMLButtonElement>(null);
 const list=useRef<HTMLDivElement>(null);
 const search=useRef({text:'',at:0});
 const [open,setOpen]=useState(false);
 const [index,setIndex]=useState(0);
 const [pos,setPos]=useState({left:0,top:0,width:0,maxHeight:0});
 const selected=options.findIndex(o=>o.value===value);
 const first=options.findIndex(o=>!o.disabled);
 const last=options.reduce((found,o,i)=>o.disabled?found:i,-1);
 const initial=options[selected]?.disabled||selected<0?first:selected;
 function show(i=initial){if(first<0||disabled)return;setIndex(i);setOpen(true)}
 function pick(i:number){const o=options[i];if(!o||o.disabled)return;onChange(o.value);setOpen(false);trigger.current?.focus()}
 function move(i:number,d:number){
  for(let step=0;step<options.length;step++){
   i=(i+d+options.length)%options.length;
   if(!options[i].disabled){setIndex(i);return}
  }
 }
 useLayoutEffect(()=>{
  if(!open)return;
  const place=()=>{
   const box=trigger.current?.getBoundingClientRect();if(!box)return;
   const availableDown=innerHeight-box.bottom-10;
   const availableUp=box.top-10;
   const down=availableDown>=Math.min(240,options.length*40+10)||availableDown>=availableUp;
   const maxHeight=Math.max(36,Math.min(260,down?availableDown:availableUp));
   const height=Math.min(maxHeight,options.length*40+10);
   const width=Math.min(innerWidth-20,Math.max(compact?188:box.width,168));
   setPos({left:Math.max(10,Math.min(innerWidth-width-10,box.right-width)),width,top:down?box.bottom+5:box.top-height-5,maxHeight});
  };
  place();
  window.addEventListener('resize',place);
  window.addEventListener('scroll',place,true);
  return()=>{window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true)};
 },[open,options.length,compact]);
 useEffect(()=>{if(open)list.current?.querySelector('[data-active=true]')?.scrollIntoView({block:'nearest'})},[open,index]);
 useEffect(()=>{
  if(!open)return;
  function outside(e:PointerEvent){if(e.target instanceof Node&&!trigger.current?.contains(e.target)&&!list.current?.contains(e.target))setOpen(false)}
  document.addEventListener('pointerdown',outside);
  return()=>document.removeEventListener('pointerdown',outside);
 },[open]);
 return <>
  <button type="button" ref={trigger} className={'select-trigger'+(compact?' compact':'')} role="combobox" aria-label={label}
   aria-haspopup="listbox" aria-expanded={open} aria-controls={open?id:undefined} aria-activedescendant={open?id+'-'+index:undefined}
   disabled={disabled||first<0} onClick={()=>open?setOpen(false):show()} onBlur={()=>setOpen(false)}
   onKeyDown={e=>{
    if(e.key==='Tab'){setOpen(false);return}
    if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);return}
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(open)pick(index);else show();return}
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();if(open)move(index,e.key==='ArrowDown'?1:-1);else show();return}
    if(e.key==='Home'||e.key==='End'){e.preventDefault();const target=e.key==='Home'?first:last;if(open)setIndex(target);else show(target);return}
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.length===1){
     const at=Date.now();const text=(at-search.current.at<700?search.current.text:'')+e.key.toLowerCase();
     search.current={at,text};const i=options.findIndex(v=>!v.disabled&&v.label.toLowerCase().startsWith(text));
     if(i>=0){e.preventDefault();if(open)setIndex(i);else show(i)}
    }
   }}><span>{options[selected]?.label??options[first]?.label??'没有选项'}</span><ChevronDown size={16}/></button>
  {open&&createPortal(<div id={id} ref={list} className="select-popover" role="listbox" aria-label={label} style={pos}>
    {options.map((o,i)=><div key={o.value} id={id+'-'+i} role="option" aria-selected={i===selected} aria-disabled={o.disabled}
     data-active={i===index} onPointerMove={()=>{if(!o.disabled)setIndex(i)}} onPointerDown={e=>e.preventDefault()} onClick={()=>pick(i)}>
      <span>{o.label}</span>{i===selected&&<Check size={16}/>}
    </div>)}
  </div>,document.body)}
 </>;
}

const schemes=[
 ['#f6c367','#9e382b','#522939','#ffe0a2'],
 ['#99c8ab','#316d6d','#17324a','#d9efbd'],
 ['#f8988b','#953b67','#432447','#ffd7cc'],
 ['#8fa9de','#4154a1','#242842','#dceaff'],
 ['#d5b6dd','#684983','#312c50','#ffd6ec'],
 ['#9ecdcb','#42747e','#253940','#ddf6d1'],
];
const covers:Record<string,number>={'local:USUAN1400037':0,'local:USUAN1400011':4,'local:USUAN1100772':2,'local:helix-1':3};
export function Art({seed='',className=''}:{seed?:string;className?:string}){
 const id=useId().replace(/[^a-z0-9-]/gi,'');
 const n=Math.abs([...seed].reduce((sum,c)=>(sum*31+c.codePointAt(0)!)|0,0));
 const i=covers[seed]??n%schemes.length,[a,b,c,d]=schemes[i];
 return <svg aria-hidden="true" className={'art '+className} focusable="false" viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice">
  <defs><linearGradient id={id} x2="1" y2="1"><stop stopColor={a}/><stop offset="1" stopColor={b}/></linearGradient></defs>
  <path d="M0 0h160v160H0Z" fill={c}/><circle cx={i%2?105:62} cy="64" r="63" fill={'url(#'+id+')'}/>
  <path d={i%2?'M0 123Q30 51 80 94t80-40v106H0Z':'M0 132Q50 74 100 98t60 18v44H0Z'} fill={b}/>
  {[0,1,2,3,4,5,6].map(j=><path key={j} d={'M-10 '+(116+j*7)+' Q54 '+(59+j*13)+' 92 '+(111+j*4)+' T170 '+(82+j*7)} fill="none" stroke={d} strokeOpacity={.63-j*.053} strokeWidth="1.5"/>)}
  <path d="M15 18h22m-22 6h12m98 118h18" fill="none" stroke={d} strokeWidth="2"/>
 </svg>;
}
