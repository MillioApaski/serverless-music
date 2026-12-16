import type { Track } from './index';
import rows from './recordings.json' with {type:'json'};

export const pilotSourceId = 'incompetech-pilot';
export const directId = 'incompetech-direct';
export const helixId = 'soundhelix';
export const catalogSources = [pilotSourceId,directId,helixId];
export const base = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/';
export const helixBase = 'https://www.soundhelix.com/examples/mp3/';
export const pilotAudioUrl = base+'Carefree.mp3';
const license='https://creativecommons.org/licenses/by/4.0/';
const helixPage='https://www.soundhelix.com/audio-examples';
export function credit(code:string) {
  return code.startsWith('helix-') ? {work:helixPage,license:helixPage,label:'SoundHelix'} :
    {work:'https://incompetech.com/music/royalty-free/index.html?isrc='+code,license,label:'CC BY 4.0'};
}
export const pilotCredit = { title:'Carefree',artist:'Kevin MacLeod',...credit('USUAN1400037') };
export const catalog = new Map<string,Track>();
const filenames = new Map<string,string>();
const allowed = new Set<string>();
for(const [isrc,title,file,seconds] of rows as [string,string,string,number][]){
  catalog.set(isrc,{id:'local:'+isrc,title,artists:['Kevin MacLeod'],album:'Incompetech',duration:seconds,isrc,identifiers:[{platform:'local',id:isrc}]});
  filenames.set(isrc,file);
  allowed.add(base+encodeURIComponent(file));
}
for(let n=1;n<=7;n++){
  const code='helix-'+n;
  catalog.set(code,{id:'local:'+code,title:'SoundHelix Song '+n,artists:['T. Schürger'],album:'SoundHelix',identifiers:[{platform:'local',id:code}]});
  filenames.set(code,'SoundHelix-Song-'+n+'.mp3');
  allowed.add(helixBase+filenames.get(code));
}
export function fileName(code:string){return filenames.get(code)}
export function approvedRecording(id:string,url:string) {
  return catalogSources.includes(id)&&allowed.has(url)&&url.startsWith(id===helixId?helixBase:base);
}
export function pilotRecording(track:Track){
  const isrc=track.isrc?.toUpperCase().replace(/[-\s]/g,'');
  const local=track.identifiers.filter(i=>i.platform==='local'&&catalog.has(i.id));
  if(local.some(i=>i.id!==(isrc??local[0].id)))return undefined;
  if(isrc!==undefined)return /^USUAN\d{7}$/.test(isrc)&&catalog.has(isrc)?isrc:undefined;
  return track.identifiers.find(i=>i.platform==='local'&&catalog.has(i.id))?.id;
}
export const pilotPlaylist={
  name:'开放授权试听',platform:'native',tracks:[
    catalog.get('USUAN1400037')!,
    {id:'local:no-source',title:'尚未匹配的录音',artists:['未知歌手'],album:'',identifiers:[]},
    catalog.get('USUAN1400011')!,catalog.get('USUAN1100772')!,
  ],
};
