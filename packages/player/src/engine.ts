export interface Playable {
  id: string;
  title: string;
  artist: string;
}

export type PlayerState = 'idle' | 'resolving' | 'playing' | 'paused' | 'blocked' | 'error';
export type PlaybackOrder = 'sequential' | 'shuffle' | 'repeat-all' | 'repeat-one';
export type ResolveAudio = (signal: AbortSignal) => Promise<string>;

export interface QueueEntry extends Playable {
  resolve: ResolveAudio;
  candidates?: () => Candidate[];
}
export interface Candidate {
  name: string;
  resolve: ResolveAudio;
  success?: () => void;
  failure?: () => void;
  ttl?: number;
}

export class PlayerEngine {
  private generation = 0;
  private options: Candidate[] = [];
  private active?: Candidate;
  private expires = Infinity;
  private renewed = false;
  private initialTime = 0;
  private playedAt = 0;
  private timer?: ReturnType<typeof setTimeout>;
  readonly failures = new Set<string>();
  get sourceName(){return this.active?.name}
  private controller?: AbortController;
  private listeners = new Set<() => void>();
  private entries: QueueEntry[] = [];
  private shufflePlayed = new Set<string>();
  private shuffleHistory: string[] = [];
  private nextUp: string[] = [];

  state: PlayerState = 'idle';
  track?: Playable;
  error = '';
  order: PlaybackOrder = 'sequential';

  constructor(readonly audio: HTMLAudioElement) {
    audio.preload = 'metadata';
    audio.addEventListener('timeupdate', () => {
      if(this.state==='playing' && audio.currentTime>0) this.playedAt=audio.currentTime;
    });
    audio.addEventListener('loadedmetadata', () => {
      if(this.initialTime>0){this.seek(this.initialTime);this.initialTime=0}
    });
    audio.addEventListener('pause', () => {
      if (this.state === 'playing') {
        this.state = 'paused';
        this.emit();
      }
    });
    audio.addEventListener('error', () => {
      if(audio.src && this.active && this.state!=='blocked')void this.fail(this.generation,'音频加载失败');
    });
    audio.addEventListener('ended', () => {
      if(this.state!=='playing' && this.state!=='paused')return;
      if (this.order === 'repeat-one' && this.track) {
        this.seek(0);
        void this.resume();
      } else if (this.canSkip(1)) {
        void this.skip(1);
      } else {
        this.state = 'paused';
        this.emit();
      }
    });
  }

  get queue(): readonly QueueEntry[] {
    return this.entries;
  }

  subscribe = (callback: () => void) => {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  };

  private emit() {
    this.listeners.forEach(callback => callback());
  }

  setOrder(order: PlaybackOrder) {
    this.order = order;
    this.shufflePlayed.clear();
    this.shuffleHistory = [];
    this.emit();
  }

  enqueue(entry: QueueEntry, next = false) {
    const existing = this.entries.findIndex(item => item.id === entry.id);
    if (entry.id === this.track?.id || (existing >= 0 && !next)) return;
    if (existing >= 0) this.entries.splice(existing, 1);
    const current = this.entries.findIndex(item => item.id === this.track?.id);
    this.entries.splice(next ? current + 1 : this.entries.length, 0, entry);
    if (next) this.nextUp = [entry.id, ...this.nextUp.filter(id => id !== entry.id)];
    this.emit();
  }

  remove(id: string) {
    if (id === this.track?.id) return;
    this.entries = this.entries.filter(entry => entry.id !== id);
    this.nextUp = this.nextUp.filter(item => item !== id);
    this.shufflePlayed.delete(id);
    this.shuffleHistory = this.shuffleHistory.filter(item => item !== id);
    this.emit();
  }

  replace(entries:QueueEntry[],current?:string,position=0){
    this.reset();
    this.entries=[...new Map(entries.map(v=>[v.id,v])).values()];
    this.nextUp=[];
    this.track=this.entries.find(v=>v.id===current);
    if(this.track){this.state='paused';this.initialTime=position}
    this.emit();
  }

  async playQueued(id: string, automatic=false) {
    const entry = this.entries.find(item => item.id === id);
    if (!entry) return;
    this.nextUp = this.nextUp.filter(item => item !== id);
    if (this.order === 'shuffle' && this.track && this.track.id !== id) {
      this.shuffleHistory.push(this.track.id);
      this.shufflePlayed.add(this.track.id);
    }
    this.shufflePlayed.add(id);
    if(!automatic)this.failures.delete(entry.id);
    await this.select(entry, entry.resolve);
  }

  private adjacent(direction: -1 | 1) {
    const current = this.entries.findIndex(item => item.id === this.track?.id);
    if (current < 0) return direction === 1 ? this.entries[0] : undefined;
    const candidate = this.entries[current + direction];
    if (candidate || this.order !== 'repeat-all') return candidate;
    return direction === 1 ? this.entries[0] : this.entries.at(-1);
  }

  canSkip(direction: -1 | 1) {
    if (direction === 1 && this.nextUp.length) return true;
    if (this.order !== 'shuffle') return Boolean(this.adjacent(direction));
    return direction === 1
      ? this.entries.some(entry => entry.id !== this.track?.id)
      : this.shuffleHistory.length > 0;
  }

  async skip(direction: -1 | 1) {
    if (direction === 1 && this.nextUp.length) {
      await this.playQueued(this.nextUp[0]);
      return;
    }
    if (this.order !== 'shuffle') {
      const entry = this.adjacent(direction);
      if (entry) await this.playQueued(entry.id);
      return;
    }
    if (direction === -1) {
      const previousId = this.shuffleHistory.pop();
      const previous = this.entries.find(entry => entry.id === previousId);
      if (previous) await this.select(previous, previous.resolve);
      return;
    }
    const others = this.entries.filter(entry => entry.id !== this.track?.id);
    if (!others.length) return;
    let candidates = others.filter(entry => !this.shufflePlayed.has(entry.id));
    if (!candidates.length) {
      this.shufflePlayed.clear();
      candidates = others;
    }
    await this.playQueued(candidates[Math.floor(Math.random() * candidates.length)].id);
  }

  async select(track: Playable, resolve: ResolveAudio, position=0) {
    const entry=track as QueueEntry;
    this.track=track;
    this.playedAt=0;
    this.initialTime=position;
    this.options=entry.candidates?.()??[{name:'',resolve}];
    this.renewed=false;
    await this.attempt();
  }

  private async attempt(){
    const generation = ++this.generation;
    clearTimeout(this.timer);
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.state='resolving';
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.error = '';
    const option=this.active=this.options.shift();
    this.emit();
    if(!option)return this.exhausted();
    this.expires=Infinity;
    this.timer=setTimeout(()=>void this.fail(generation,'解析或播放超时'),18000);
    try {
      const url=await option.resolve(controller.signal);
      if (generation !== this.generation) return;
      if(option.ttl)this.expires=Date.now()+option.ttl;
      this.audio.src=url;
      await this.start(generation);
    }catch(error){
      await this.fail(generation,String(error));
    }
  }

  private async start(generation:number){
    try{
      await this.audio.play();
    }catch(e){
      if(generation!==this.generation)return;
      if(e instanceof DOMException && e.name==='NotAllowedError'){
        clearTimeout(this.timer);
        this.state='blocked'; this.error='浏览器暂停了自动播放，请按播放键继续'; this.emit();
      }else await this.fail(generation,'音频加载失败');
      return;
    }
    if(generation!==this.generation)return;
    clearTimeout(this.timer);
    this.state='playing';this.error='';
    if(this.track){
      this.failures.delete(this.track.id);
      this.active?.success?.();
      try{this.updateMediaSession(this.track)}catch{/* Partial Media Session support. */}
    }
    this.emit();
  }

  private async fail(generation:number,message:string){
    if(generation!==this.generation||!this.active)return;
    if(this.playedAt>0)this.initialTime=this.playedAt;
    if(!this.renewed&&Date.now()>=this.expires){
      this.renewed=true;
      this.options.unshift(this.active);
    }else this.active.failure?.();
    if(this.options.length)return this.attempt();
    this.exhausted(message);
  }

  private exhausted(message='没有可用音源'){
    ++this.generation;
    clearTimeout(this.timer);
    this.controller?.abort();
    this.active=undefined;
    this.state='error';
    this.audio.pause();
    if(this.track)this.failures.add(this.track.id);
    this.error=message;
    this.emit();
    const i=this.entries.findIndex(e=>e.id===this.track?.id);
    if(i<0)return;
    // A failed item never wraps forever, including repeat-one or shuffle mode.
    const pool=this.entries.slice(i+1);
    if(this.order==='repeat-all'||this.order==='shuffle')pool.push(...this.entries.slice(0,i));
    const next=pool.find(entry=>!this.failures.has(entry.id));
    const failedGeneration=this.generation;
    if(next)queueMicrotask(()=>{
      if(failedGeneration===this.generation)void this.playQueued(next.id,true);
    });
  }

  private updateMediaSession(track: Playable) {
    if (typeof navigator === 'undefined' || !navigator.mediaSession) return;
    const session = navigator.mediaSession;
    session.metadata = new MediaMetadata({ title: track.title, artist: track.artist });
    session.setActionHandler('play', () => void this.resume());
    session.setActionHandler('pause', () => this.pause());
    session.setActionHandler('seekto', detail => {
      if (detail.seekTime !== undefined) this.seek(detail.seekTime);
    });
    session.setActionHandler('previoustrack', () => void this.skip(-1));
    session.setActionHandler('nexttrack', () => void this.skip(1));
  }

  async resume() {
    if(this.state==='resolving'||!this.track)return;
    if(!this.audio.src||this.state==='error'||Date.now()>=this.expires){
      const entry=this.entries.find(e=>e.id===this.track?.id);
      if(entry)await this.select(entry,entry.resolve,this.initialTime||this.playedAt);
      return;
    }
    await this.start(this.generation);
  }

  pause() {
    if(this.state==='resolving'){
      ++this.generation;
      clearTimeout(this.timer);
      this.controller?.abort();
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    this.audio.pause();
    this.state = 'paused';
    this.emit();
  }

  seek(time: number) {
    if (Number.isFinite(time) && time >= 0 && Number.isFinite(this.audio.duration)) {
      this.audio.currentTime = Math.min(time, this.audio.duration);
    }
  }

  setVolume(value: number) {
    if (Number.isFinite(value)) this.audio.volume = Math.max(0, Math.min(1, value));
  }

  reset() {
    ++this.generation;
    this.active=undefined;
    this.failures.clear();
    this.initialTime=this.playedAt=0;
    clearTimeout(this.timer);
    this.controller?.abort();
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.track = undefined;
    this.shuffleHistory = [];
    this.shufflePlayed.clear();
    this.state = 'idle';
    this.error = '';
    this.emit();
  }
}

let singleton: PlayerEngine | undefined;
export const player = () => singleton ??= new PlayerEngine(new Audio());
