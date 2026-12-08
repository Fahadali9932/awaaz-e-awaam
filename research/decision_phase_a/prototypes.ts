/**
 * Tiny supervised concept classifier: TF-IDF weighted word/character prototype
 * similarity on only the training incident families. Learned evidence is
 * independent of hand-authored relation decisions, not a confidence guarantee.
 */
import {canonicalize} from "./concepts.ts";
import {type DepartmentId} from "../../supabase/functions/_shared/v11-engine.ts";
export const departments:DepartmentId[]=["kelectric","kmc","kwsc","sbca","ssgc","sswmb"];
export type Catalog=Record<DepartmentId,string[][]>;
type Vector=Record<string,number>;
export type Prototype={dept:DepartmentId;family:string;vector:Vector};
export type Model={prototypes:Prototype[];idf:Vector;familyCount:number};
const stop=new Set("hai hain tha thi thay ho hua hui gaya gayi ka ki ke se par pe mein aur ab aaj kal this that the of in on at is are has have been our my their please sir janab bhai".split(" "));
function features(text:string):Vector{
 const t=canonicalize(text);
 const tokens=t.match(/[\p{L}\p{N}]+/gu)?.filter(w=>!stop.has(w)&&!/^\d+$/u.test(w))??[];
 const v:Vector=Object.create(null);
 const add=(k:string,w:number)=>v[k]=(v[k]??0)+w;
 for(const word of tokens){
  add("w:"+word,2);
  const s="^"+word+"$";
  for(let n=3;n<=4;n++)for(let i=0;i+n<=s.length;i++)add("c:"+s.slice(i,i+n),.35);
 }
 for(let i=1;i<tokens.length;i++)add("b:"+tokens[i-1]+" "+tokens[i],1);
 return v;
}
function weight(v:Vector,idf:Vector):Vector{
 const out:Vector=Object.create(null);let sum=0;
 for(const [k,value] of Object.entries(v)){
  if(idf[k]===undefined)continue;
  const x=Math.log1p(value)*idf[k];out[k]=x;sum+=x*x;
 }
 const norm=Math.sqrt(sum)||1;
 for(const k of Object.keys(out))out[k]/=norm;
 return out;
}
function cosine(a:Vector,b:Vector){let s=0;for(const [k,x] of Object.entries(a))s+=x*(b[k]??0);return s;}
export function train(catalog:Catalog):Model{
 const raw:{dept:DepartmentId;family:string;vector:Vector}[]=[];
 const df:Vector=Object.create(null);
 for(const dept of departments){
  for(const row of catalog[dept].slice(0,6)){
   const [family,...texts]=row;
   for(const text of texts){
    const vector=features(text);for(const k of Object.keys(vector))df[k]=(df[k]??0)+1;
    raw.push({dept,family:dept+":"+family,vector});
   }
  }
 }
 const idf:Vector=Object.create(null);for(const [k,count] of Object.entries(df))idf[k]=Math.log((raw.length+1)/(count+1))+1;
 const prototypes=raw.map(p=>({...p,vector:weight(p.vector,idf)}));
 return {prototypes,idf,familyCount:new Set(prototypes.map(x=>x.family)).size};
}
export function classifyPrototype(text:string,model:Model):{dept:DepartmentId;score:number}[]{
 const v=weight(features(text),model.idf);
 const scores=new Map<DepartmentId,number>(departments.map(d=>[d,0]));
 for(const p of model.prototypes)scores.set(p.dept,Math.max(scores.get(p.dept)??0,cosine(v,p.vector)));
 return [...scores].map(([dept,score])=>({dept,score})).sort((a,b)=>b.score-a.score||a.dept.localeCompare(b.dept));
}
