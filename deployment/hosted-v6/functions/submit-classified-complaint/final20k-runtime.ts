import { blake2s } from "npm:@noble/hashes@1.8.0/blake2s";
import cfg from "./final20k-config.json" with {type:"json"};
export const MODEL_SHA="922fa9e086f45e3798158209448e2d4be12c2b92c2177e5d919587dffa1b5fb8";
const digest="9d9386e2175b60faa650921ec11f494fbd412536d144234bd6acd885dc67d577";
const BASE="https://raw.githubusercontent.com/Fahadali9932/awaaz-e-awaam/f8794cd33031d9af94e0aae2c30622112638b2c6/hosted-model-package/";
async function loadKernel(){
 const parts:string[]=[];
 // Download immutable public weights only. No citizen data is transmitted.
 const signal=AbortSignal.timeout(12000);
 for(let i=0;i<22;i+=6){
  const batch=await Promise.all(Array.from({length:Math.min(6,22-i)},(_,j)=>i+j).map(async j=>{
   const url=BASE+"weights-"+String(j).padStart(2,"0")+".ts";
   const response=await fetch(url,{signal,redirect:"error",headers:{Accept:"text/plain"}});
   if(!response.ok)throw Error("Model asset unavailable");
   const t=await response.text();
   const m=/^export default "([A-Za-z0-9+/=]+)";\s*$/.exec(t);
   if(!m||m[1].length!==(j===21?79568:196608))throw Error("Model asset malformed");
   return m[1];
  }));
  parts.push(...batch);
 }
 const s=atob(parts.join(""));
 if(s.length!==3156251)throw Error("Model length mismatch");
 const bytes=new Uint8Array(s.length);for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i);
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 if(actual!==digest)throw Error("Model integrity verification failed");
 return (await WebAssembly.instantiate(bytes,{math:{exp:Math.exp,log:Math.log}})).instance;
}
type Ex={memory:WebAssembly.Memory;word_ptr:()=>number;char_ptr:()=>number;output_ptr:()=>number;original:(n:number)=>number;candidate:(n:number)=>number};
let ex:Ex;
let loading:Promise<void>|undefined;
let failedAt=0;
export function initialize():Promise<void>{
 if(ex)return Promise.resolve();
 if(loading)return loading;
 if(Date.now()-failedAt<60000)return Promise.reject(Error("Model initialization cooldown"));
 loading=loadKernel().then(instance=>{ex=instance.exports as unknown as Ex;}).catch(e=>{failedAt=Date.now();throw e;}).finally(()=>{loading=undefined});
 return loading;
}
function run(e:{ids:number[],chars:number[][]},which:"original"|"candidate"){
 const w=new Int32Array(ex.memory.buffer,ex.word_ptr(),e.ids.length),ch=new Int32Array(ex.memory.buffer,ex.char_ptr(),e.ids.length*12);
 w.set(e.ids);ch.set(e.chars.flat());if(!ex[which](e.ids.length))throw Error("Inference rejected token length");
 const r=Array.from(new Float32Array(ex.memory.buffer,ex.output_ptr(),which==="original"?14:15));
 return {label:r.slice(0,6),count:r.slice(6,13),review:r[13],compound:r[14]??0};
}
function tokenize(t:string,v:Record<string,number>){
 const tokens=Array.from(t.matchAll(/[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]/gu),m=>m[0].normalize("NFKC").toLowerCase().replace(/ß/g,"ss").replace(/ς/g,"σ"));
 if(tokens.length<1||tokens.length>512)throw new Error("Unsupported token count");
 const ids=tokens.map(w=>Object.hasOwn(v,w)?v[w]:1);
 const chars=tokens.map(w=>{
  const cs=Array.from("^"+w+"$"),grams=new Set<string>();
  for(const n of [2,3,4])for(let i=0;i<=cs.length-n;i++)grams.add(cs.slice(i,i+n).join(""));
  const codes=new Set<number>();
  for(const g of grams){const h=blake2s(new TextEncoder().encode(g),{dkLen:4});codes.add(new DataView(h.buffer,h.byteOffset,4).getUint32(0,true)%8191+1);}
  const out=Array.from(codes).sort((a,b)=>a-b).slice(0,12);while(out.length<12)out.push(0);return out;
 });
 return {ids,chars};
}
const argmax=(x:number[])=>x.reduce((i,v,j)=>v>x[i]?j:i,0);
function labels(s:number[],count:number,mode:string,threshold:number){
 const r=mode==="count"?s.map((_,i)=>i).sort((a,b)=>s[b]-s[a]||a-b).slice(0,count):s.map((_,i)=>i).filter(i=>s[i]>=threshold);
 return r.map(i=>cfg.departments[i]).sort();
}

export function classify(text:string){
 if(typeof text!=="string"||!text.trim()||text.length>16000||text.trim().split(/\s+/u).length>200)throw Error("Invalid complaint");
 const oe=tokenize(text,cfg.original.vocab),ce=tokenize(text,cfg.candidate.vocab);
 const old=run(oe,"original"),now=run(ce,"candidate");
 const op=cfg.original.policy,p=cfg.candidate.policy;
 const ol=labels(old.label,argmax(old.count),op.mode,op.label_threshold);
 const oldReview=old.review>=op.review_threshold||ol.length===0||ol.length>2;
 const count=argmax(now.count),s=now.label,co=now.count,rv=now.review,compound=now.compound;
 let predicted=labels(s,count,p.mode,p.label);
 let review=rv>=p.review||count>=3||predicted.length===0||predicted.length>2;
 if(!review&&predicted.length===1&&compound<p.gate&&ol.length===1&&!oldReview){predicted=ol;review=oldReview;}

 return {predicted,review,confidence:Math.max(...s),probabilities:Object.fromEntries(cfg.departments.map((d:string,i:number)=>[d,s[i]])),modelVersion:"final20k-stage2",modelSha:MODEL_SHA};
}
export function linearMemoryBytes(){return ex.memory.buffer.byteLength}
