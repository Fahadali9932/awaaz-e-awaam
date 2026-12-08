import {buildTraining} from "../decision_phase_b/training_graph.ts";
import {buildEvaluation} from "../decision_phase_b/behavioral_eval_graph.ts";
import {buildFresh} from "../decision_phase_b/fresh_graph.ts";
import {build} from "../decision_phase_a/stress.ts";
import {cases} from "../decision_phase_a/challenge.ts";
import {buildFinalChallenge} from "./final_challenge.ts";
import {buildSecond} from "./second_challenge.ts";
import {buildThird} from "./third_challenge.ts";
import {buildFourth} from "./fourth_challenge.ts";
import {buildFifth} from "./fifth_challenge.ts";
import {decideV6} from "./graph_engine.ts";
import {decideGraph} from "../decision_v5/graph_engine.ts";
import {same,type Dept} from "../decision_phase_b/contracts.ts";
type R={text:string;expected:Dept[]|"defer";bucket:string};
const [sample]=Deno.args;
const legacy=(await Deno.readTextFile(sample)).trim().split("\n").map(l=>{const x=JSON.parse(l);return {text:x.text,expected:x.review?"defer":x.expected,bucket:x.bucket} as R;});
const sets:Record<string,R[]>={development:buildEvaluation(2400,10973051),challenge:buildFresh(),calibration:buildTraining("calibration",600,91733),legacy3000:legacy,legacyStress:build("evaluation"),legacyChallenge:cases,inspected:buildFinalChallenge(),second:buildSecond(),third:buildThird(),fourth:buildFourth(),fifth:buildFifth()};
const results:Record<string,unknown>={};
for(const [name,rs] of Object.entries(sets)){
 let correct=0,wrong=0,base=0,review=0,reviewCorrect=0;const err=new Set<string>();
 for(const r of rs){const d=decideV6(r.text),b=decideGraph(r.text),actual=d.state==="ready"?d.departments:"defer",baseline=b.state==="ready"?b.departments:"defer",ok=same(r.expected,actual);
 correct+=Number(ok);base+=Number(same(r.expected,baseline));wrong+=Number(!ok&&actual!=="defer");review+=Number(r.expected==="defer");reviewCorrect+=Number(ok&&r.expected==="defer");
 if(!ok){const k=r.bucket+":"+d.reason+":"+r.expected+":"+actual;if(!err.has(k)&&err.size<10){err.add(k);console.log("V6_HIST_ERROR "+JSON.stringify({name,text:r.text,expected:r.expected,actual,reason:d.reason}));}}
 }
 results[name]={n:rs.length,correct,wrong,base,review,reviewCorrect};
}
console.log("V6_HIST "+JSON.stringify(results));
