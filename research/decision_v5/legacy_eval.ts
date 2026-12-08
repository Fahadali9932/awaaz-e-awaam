/** Legacy Phase A regression guard; no training and no final-test access. */
import {decideGraph,parseScopes} from "./graph_engine.ts";
import {normalizeV5} from "./concepts.ts";
import {build} from "../decision_phase_a/stress.ts";
import {cases} from "../decision_phase_a/challenge.ts";
import {same,type Dept} from "../decision_phase_b/contracts.ts";
import {decideV4} from "../decision_phase_a/decision_v4.ts";
import {train as trainProto,type Catalog} from "../decision_phase_a/prototypes.ts";
import {type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
type R={text:string;expected:Dept[]|"defer";bucket:string;language?:string};
const [catalog,sample,output]=Deno.args;
const proto=trainProto(JSON.parse(await Deno.readTextFile(catalog)) as Catalog);
const frozen=(await Deno.readTextFile(sample)).trim().split("\n").map(l=>{const x=JSON.parse(l);return {text:x.text,expected:x.review?"defer":x.expected,bucket:x.bucket,language:x.language} as R;});
const datasets:Record<string,R[]>={legacy3000:frozen,legacyStress:build("evaluation"),legacyChallenge:cases};
const report:Record<string,unknown>={};
for(const [name,rows] of Object.entries(datasets)){
 let correct=0,wrong=0,ready=0,required=0,review=0,baseline=0;
 const errorKeys=new Set<string>(),byBucket:Record<string,{n:number;correct:number;wrong:number}>={};
 for(const r of rows){
  const d=decideGraph(r.text),v4=decideV4(r.text,artifact,proto,{score:.12,margin:.02});
  const p=d.state==="ready"?d.departments:"defer",b=v4.state==="ready"?v4.departments:"defer";
  const hit=same(r.expected,p);
  baseline+=Number(same(r.expected,b));correct+=Number(hit);
  if(p!=="defer"){ready++;if(!hit)wrong++;}
  if(r.expected==="defer"){required++;if(hit)review++;}
  const bucket=byBucket[r.bucket]??={n:0,correct:0,wrong:0};bucket.n++;bucket.correct+=Number(hit);bucket.wrong+=Number(!hit&&p!=="defer");
  if(!hit){
   const k=r.bucket+":"+r.language+":"+r.expected+":"+p+":"+d.reason;
   if(!errorKeys.has(k)&&errorKeys.size<45){errorKeys.add(k);console.log("V5_LEGACY_ERROR "+JSON.stringify({name,bucket:r.bucket,expected:r.expected,actual:p,reason:d.reason,text:r.text,normal:normalizeV5(r.text),scopes:parseScopes(r.text).scopes}));}
  }
 }
 report[name]={n:rows.length,correct,exact:correct/rows.length,wrongReady:wrong,ready,precision:ready?(ready-wrong)/ready:null,requiredReview:required,correctReview:review,reviewRecall:required?review/required:null,v4Correct:baseline,byBucket};
}
await Deno.writeTextFile(output,JSON.stringify(report,null,2));
console.log("V5_LEGACY_REPORT "+JSON.stringify(report));
