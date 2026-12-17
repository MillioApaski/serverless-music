import {ArrowRight,FolderInput,History,Library,Play} from 'lucide-react';
import {catalog,pilotPlaylist} from '../../../packages/core/src/pilot-track';
import {collection as lib} from './library';
import {play,playList} from './playback';
import {Art,Empty} from './ui';
import type {Page} from './navigation';
const picks=[pilotPlaylist.tracks[0],pilotPlaylist.tracks[2],pilotPlaylist.tracks[3],catalog.get('helix-1')!];
export function Discover({go}:{go:(page:Page)=>void}){
 const history=lib.value.history.slice(0,3);
 const lists=lib.value.lists.slice(0,3);
 return <>
  <section className="selection">
   <div className="selection-copy"><div className="eyebrow"><span/> 精选合辑 <b>01</b></div>
    <h1>开放录音<br className="mobile-break"/>听单</h1><p>从轻快的木琴到合成器旋律。四首自由聆听的原始录音，按下播放即可开始。</p>
    <div className="selection-actions"><button className="hero-play" onClick={()=>playList(picks)}><Play fill="currentColor" size={18}/> 播放精选</button>
     <button className="hero-link" onClick={()=>go('catalog')}>探索曲库 <ArrowRight size={17}/></button></div>
   </div><div className="selection-image" aria-hidden="true"><img src="/listening-room.svg" alt=""/><span>OPEN RECORDINGS / VOL. 01</span></div>
  </section>
  <section aria-labelledby="picks-title">
   <div className="section-heading"><div><div className="eyebrow">QUICK PICKS</div><h2 id="picks-title">精选曲目</h2></div><button className="text-button" onClick={()=>go('catalog')}>全部曲目 <ArrowRight size={17}/></button></div>
   <div className="record-cards">{picks.map((t,i)=><button className="record-card" key={t.id} onClick={()=>play(t)} aria-label={'播放 '+t.title}>
     <div className="cover-wrap"><Art seed={t.id}/><span className="cover-index">{String(i+1).padStart(2,'0')}</span><span className="cover-play"><Play size={15} fill="currentColor"/></span></div>
     <strong>{t.title}</strong><small>{t.artists.join(' / ')}</small>
    </button>)}</div>
  </section>
  <div className="home-library">
   <section><div className="section-heading"><h2>最近播放</h2>{history.length>0&&<button className="text-button" onClick={()=>go('history')}>查看历史 <ArrowRight size={15}/></button>}</div>
    {history.length?<div className="compact-list">{history.map(t=><button key={t.id} onClick={()=>play(t)}><Art seed={t.id}/><span><strong>{t.title}</strong><small>{t.artists.join(' / ')}</small></span><Play size={16}/></button>)}</div>:
    <Empty icon={<History size={22}/>} title="还没有播放记录">听过的歌曲会出现在这里，随时可以接着找。</Empty>}
   </section>
   <section><div className="section-heading"><h2>收藏库</h2><button className="text-button" onClick={()=>go('lists')}>打开 <ArrowRight size={15}/></button></div>
    {lists.length?<div className="compact-list">{lists.map(l=><button key={l.id} onClick={()=>go('lists')}><span className="inline-art"><Library size={20}/></span><span><strong>{l.name}</strong><small>{l.tracks.length} 首</small></span><ArrowRight size={16}/></button>)}</div>:
    <Empty icon={<FolderInput size={22}/>} title="带上你的歌单" actions={<button className="secondary" onClick={()=>go('import')}>开始导入</button>}>从分享链接或本地文件导入，曲目与平台标识都会保留。</Empty>}
   </section>
  </div>
 </>;
}
