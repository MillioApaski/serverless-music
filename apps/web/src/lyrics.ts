export type Word={at:number;text:string};
export type Line=Word & {words:Word[];translation?:string;roman?:string};
function seconds(value:string){
 if(value.endsWith('ms'))return parseFloat(value)/1000;
 return value.replace(/s$/,'').split(':').reduce((a,b)=>60*a+Number(b),0);
}
export function parseLyrics(input:string):Line[]{
 const lines:Line[]=[];
 if(/^\s*</.test(input)){
  const xml=new DOMParser().parseFromString(input,'application/xml');
  for(const p of Array.from(xml.getElementsByTagNameNS('*','p'))){
    const line:Line={at:seconds(p.getAttribute('begin')||'0'),text:'',words:[]};
    for(const n of Array.from(p.childNodes)){
     const element=n.nodeType===1?n as Element:null;
     const text=n.textContent??'',role=element?.getAttribute('ttm:role')??element?.getAttribute('role')??'';
     if(role.includes('translation'))line.translation=text;
     else if(/roman|transliteration/.test(role))line.roman=text;
     else{
      line.text+=text;
      const at=element?.getAttribute('begin');
      if(at)line.words.push({at:seconds(at),text});
     }
    }
    if(line.text)lines.push(line);
  }
 }else{
  const delay=Number(input.match(/\[offset:([+-]?\d+)\]/i)?.[1]??0)/1000;
  for(const row of input.split(/\r?\n/)){
    if(!row.trim()||/^\[[a-z]+:/i.test(row))continue;
    const time=/\[(\d+:\d+(?:\.\d+)?)\]/g;
    const times=[...row.matchAll(time)].map(m=>seconds(m[1])-delay);
    const [main,translation,roman]=row.replace(time,'').split('|');
    const words=[...main.matchAll(/<(\d+:\d+(?:\.\d+)?)>([^<]*)/g)].map(m=>({at:seconds(m[1])-delay,text:m[2]}));
    const text=main.replace(/<\d+:\d+(?:\.\d+)?>/g,'');
    for(const at of times.length?times:[-1])lines.push({at,text,translation,roman,words});
  }
 }
 return lines.filter(l=>Number.isFinite(l.at)).sort((a,b)=>a.at-b.at);
}
