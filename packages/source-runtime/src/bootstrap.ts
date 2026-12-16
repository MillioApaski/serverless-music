// Executed ONLY inside QuickJS, never in the page's JavaScript realm.
export const bootstrap = `
(() => {
  const handlers = Object.create(null);let requestId=0;
  const codec = (...args) => __codec(JSON.stringify(args,(_,v)=>v instanceof Uint8Array?Array.from(v):v));
  const binary = (...args) => new Buffer(JSON.parse(codec(...args)));
  class Buffer extends Uint8Array {
    static from(data,encoding='utf8'){return binary('from',data instanceof ArrayBuffer?new Uint8Array(data):data,encoding)}
    static alloc(size){return new Buffer(size)}
    static isBuffer(data){return data instanceof Buffer}
    static concat(list){const out=new Buffer(list.reduce((n,v)=>n+v.length,0));let i=0;for(const v of list){out.set(v,i);i+=v.length}return out}
    toString(encoding='utf8'){return codec('string',this,encoding)}
  }
  globalThis.Buffer=Buffer;
  globalThis.lx = Object.freeze({
    version: '2.0.0', env: 'desktop', currentScriptInfo: Object.freeze({ name: 'Serverless Music' }),
    EVENT_NAMES: Object.freeze({inited:'inited',request:'request',updateAlert:'updateAlert'}),
    on(event, handler) { if (event !== 'request' || typeof handler !== 'function') throw new Error('Unsupported event'); handlers[event] = handler; },
    send(event, data) { if(event === 'inited') __emit('inited', JSON.stringify(data)); },
    request(url, options, callback) {
      let cancelled = false; const id=++requestId;
      if(typeof options==='function'){callback=options;options={}}
      options = {...options,headers:{...options?.headers}};
      if(options.form){
        options.body=Object.entries(options.form).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
        options.headers['content-type']='application/x-www-form-urlencoded';
      } else if(options.formData){
        const boundary='----lx'+id;
        const crlf=String.fromCharCode(13,10);
        options.body=Object.entries(options.formData).map(([key,v])=>{
          if(!/^[a-zA-Z0-9_-]+$/.test(key)||typeof v!=='string')throw Error('Only text formData fields supported');
          return '--'+boundary+crlf+'Content-Disposition: form-data; name="'+key+'"'+crlf+crlf+v+crlf;
        }).join('')+'--'+boundary+'--'+crlf;
        options.headers['content-type']='multipart/form-data; boundary='+boundary;
      } else if(typeof options.body==='object'){
        options.body=JSON.stringify(options.body);
        options.headers['content-type']='application/json';
      }
      __http(JSON.stringify({url,method:options.method||'GET',headers:options.headers||{},body:options.body,timeout:options.timeout}),id).then(
        response => { if(cancelled) return; const r=JSON.parse(response);if((r.headers['content-type']||'').includes('application/json')){try{r.body=JSON.parse(r.body)}catch{}} callback(null,r,r.body); },
        error => { if(!cancelled) callback(new Error(String(error)),null,null); }
      );
      return () => { cancelled = true; __cancelHttp(id); };
    },
    utils:Object.freeze({
      buffer:{from:Buffer.from,bufToString:(b,e)=>codec('string',b,e)},
      crypto:{md5:b=>codec('md5',b),sha256:b=>codec('sha256',b),randomBytes:n=>binary('random',n),
        aesEncrypt:(b,mode,key,iv)=>binary('aes',b,mode,key,iv)},
      zlib:{inflateRaw:async b=>binary('inflate',b),deflateRaw:async b=>binary('deflate',b)}
    })
  });
  globalThis.console = Object.freeze({log(){},warn(){},error(){}});
  const timers = new Map(); let sequence = 0;
  globalThis.setTimeout = (fn,ms=0) => { if(timers.size>=16) throw new Error('Timer limit');const id=++sequence; timers.set(id,fn);__delay(Math.min(Math.max(Number(ms)||0,0),10000)).then(()=>{const f=timers.get(id);timers.delete(id);if(f)f();});return id; };
  globalThis.clearTimeout = id => timers.delete(id);
  globalThis.__dispatch = json => Promise.resolve().then(()=>{if(!handlers.request)throw new Error('No request handler');return handlers.request(JSON.parse(json));}).then(value=>__emit('result',JSON.stringify(value)),error=>__emit('error',String(error)));
})();`;
