/** Lightweight learned atomic verifier, offline experiment only.
 * Character/word n-grams projected to bounded feature hashing. Supervision
 * from graph units, not the V6 decisions or inspected final challenge.
 */
import {normalizeV6} from "./concepts.ts";
import {DEPTS,type Dept,type Scenario,sha256,canonicalKey} from "../decision_phase_b/contracts.ts";
const DIM=8192,HEADS=7;
type X=[number,number];
export type Model={weights:Float32Array[];bias:Float32Array;trainHash:string;n:number};
function hash(s:string){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;}
function features(text:string):X[]{
 const m=new Map<number,number>();
 const add=(s:string,w:number)=>{const h=hash(s),i=h%DIM;m.set(i,(m.get(i)??0)+((h&0x80000000)?-w:w));};
 for(const [prefix,src] of [["r:",text.normalize("NFKC").toLowerCase()],["n:",normalizeV6(text)]]){
  const words=src.match(/\p{L}[\p{L}\p{M}]*/gu)??[];
  for(const w of words){add(prefix+"w:"+w,1.5);const t="^"+w+"$";for(let n=2;n<=4;n++)for(let j=0;j+n<=t.length;j++)add(prefix+"c:"+t.slice(j,j+n),.3);}
  for(let i=1;i<words.length;i++)add(prefix+"b:"+words[i-1]+" "+words[i],1);
 }
 const norm=Math.sqrt([...m.values()].reduce((s,v)=>s+v*v,0))||1;return [...m].map(([i,v])=>[i,v/norm]);
}
const sigmoid=(x:number)=>1/(1+Math.exp(-Math.max(-30,Math.min(30,x))));
export async function fit(rows:Scenario[]):Promise<Model>{
 if(!rows.length||rows.some(r=>r.partition!=="train"))throw Error("train partition only");
 const unique=new Map<string,{text:string;y:number[]}>();
 for(const r of rows)for(const u of r.units){
  const active=new Set(u.issues.filter(i=>i.role==="active").map(i=>i.dept));
  const y=[...DEPTS.map(d=>Number(active.has(d))),Number(u.issues.some(i=>i.role==="uncertain"))];
  const k=canonicalKey(u.text),p=unique.get(k);
  if(p&&JSON.stringify(p.y)!==JSON.stringify(y))throw Error("conflicting atomic labels");
  unique.set(k,{text:u.text,y});
 }
 const units=[...unique.values()],examples=units.map(u=>({x:features(u.text),y:u.y}));
 const weights=Array.from({length:HEADS},()=>new Float32Array(DIM)),bias=new Float32Array(HEADS),order=examples.map((_,i)=>i);
 let seed=0x9912abc;const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
 for(let ep=0;ep<10;ep++){
  for(let i=order.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
  const rate=.25/Math.sqrt(1+.25*ep);
  for(const i of order){const{x,y}=examples[i];for(let h=0;h<HEADS;h++){let z=bias[h];for(const [i,v]of x)z+=weights[h][i]*v;const e=(sigmoid(z)-y[h])*(y[h]?2.2:1);bias[h]-=rate*e;for(const[i,v]of x)weights[h][i]-=rate*(e*v+.00005*weights[h][i]);}}
 }
 return {weights,bias,trainHash:await sha256(JSON.stringify(units)),n:units.length};
}
export function predict(text:string,m:Model){
 const x=features(text),ps=m.weights.map((w,h)=>{let z=m.bias[h];for(const[i,v]of x)z+=w[i]*v;return sigmoid(z);});
 return {active:Object.fromEntries(DEPTS.map((d,i)=>[d,ps[i]])) as Record<Dept,number>,uncertain:ps[6]};
}
export function artifact(m:Model){return {schema:1,dimension:DIM,trainHash:m.trainHash,n:m.n,weights:m.weights.map(w=>Array.from(w)),bias:Array.from(m.bias)};}
