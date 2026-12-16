// Pure, bounded byte transforms. No privileged object crosses the guest boundary.
import { cbc,ecb } from '@noble/ciphers/aes';
import { md5 } from '@noble/hashes/legacy';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex,hexToBytes } from '@noble/hashes/utils';
import { deflateSync,inflateSync } from 'fflate';

export function transform(json:string){
  if(json.length>262144)throw Error('Codec input limit');
  const [op,input,encoding,secret,vector]=JSON.parse(json);
  const bytes=(v:unknown)=>typeof v==='string'?new TextEncoder().encode(v):Array.isArray(v)?Uint8Array.from(v):(()=>{throw Error('Bad byte sequence')})();
  const b=bytes(op==='random'?[]:input);
  const array=(value:Uint8Array)=>JSON.stringify(Array.from(value));
  switch(op){
    case 'from':
      if(typeof input!=='string')return array(b);
      if(encoding==='hex')return array(hexToBytes(input));
      if(encoding==='base64')return array(Uint8Array.from(atob(input),v=>v.charCodeAt(0)));
      return array(b);
    case 'string':
      if(encoding==='hex')return bytesToHex(b);
      if(encoding==='base64')return btoa(Array.from(b,n=>String.fromCharCode(n)).join(''));
      return new TextDecoder().decode(b);
    case 'md5':return bytesToHex(md5(b));
    case 'sha256':return bytesToHex(sha256(b));
    case 'random':
      if(!Number.isInteger(input)||input<1||input>4096)throw Error('Bad random length');
      return array(crypto.getRandomValues(new Uint8Array(input)));
    case 'aes':
      if(encoding==='aes-128-cbc'||encoding==='aes-256-cbc')return array(cbc(bytes(secret),bytes(vector)).encrypt(b));
      if(encoding==='aes-128-ecb'||encoding==='aes-256-ecb')return array(ecb(bytes(secret)).encrypt(b));
      throw Error('Unsupported AES mode');
    case 'deflate':return array(deflateSync(b));
    case 'inflate':{
      const out=inflateSync(b,{out:new Uint8Array(65537)});
      if(out.length>=65537)throw Error('Inflate limit');
      return array(out);
    }
    default:throw Error('Unsupported byte operation');
  }
}
