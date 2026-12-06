import { blake2s } from "npm:@noble/hashes@1.8.0/blake2s";
import cfg from "./config.json" with {type:"json"};
import {encoded,digest} from "./kernel.ts";
export const MODEL_SHA="922fa9e086f45e3798158209448e2d4be12c2b92c2177e5d919587dffa1b5fb8";
const bin=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bin)),b=>b.toString(16).padStart(2,"0")).join("");
if(actual!==digest)throw Error("Model integrity verification failed");
const {instance}=await WebAssembly.instantiate(bin,{math:{exp:Math.exp,log:Math.log}});
const ex=instance.exports as unknown as {memory:WebAssembly.Memory;word_ptr:()=>number;char_ptr:()=>number;output_ptr:()=>number;original:(n:number)=>number;candidate:(n:number)=>number};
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
