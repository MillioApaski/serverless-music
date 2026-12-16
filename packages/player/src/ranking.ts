import type {Source} from '../../core/src/index';
export interface Preference{
  muted:string[];
  preferred:string;
  quality:string;
  priority:Record<string,number>;
}
interface Stats{ok:number;bad:number;streak:number;ms:number;until:number}
export class Ranking{
  readonly stats = new Map<string,Stats>();
  mark(id:string,success:boolean,ms:number,now=Date.now()){
    const s=this.stats.get(id)??{ok:0,bad:0,streak:0,ms,until:0};
    if(success){s.ok++;s.streak=0;s.until=0}
    else {s.bad++;if(++s.streak>=2)s.until=now+Math.min(300000,30000*2**(s.streak-2))}
    s.ms=s.ms*.7+ms*.3;
    this.stats.set(id,s);
  }
  list(sources:Source[],pref:Preference,now=Date.now()){
    const score=(s:Source)=>{
      const h=this.stats.get(s.id);
      return (s.id===pref.preferred?1000:0)+(pref.priority[s.id]??s.priority)
        +(s.supportedQualities.includes(pref.quality)?50:0)
        +({available:5,untested:0,partial:-5,stale:0,unavailable:-50})[s.healthStatus]
        +(h?30*(h.ok+1)/(h.ok+h.bad+2)-15-Math.min(10,h.ms/1000):0);
    };
    return sources.filter(s=>s.enabled&&!pref.muted.includes(s.id)&&(this.stats.get(s.id)?.until??0)<=now)
      .sort((a,b)=>score(b)-score(a));
  }
}
