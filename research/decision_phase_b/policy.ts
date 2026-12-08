/** Phase B shadow policy: independently trained unit-level votes plus V4. */
import {decideV4,sourceSpans} from "../decision_phase_a/decision_v4.ts";
import {type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import {type Model as PrototypeModel} from "../decision_phase_a/prototypes.ts";
import {predict,type Model} from "./learner.ts";
import {DEPTS,type Dept,same} from "./contracts.ts";
export type Thresholds={active:number;uncertainty:number};
export type Decision={state:"ready"|"review"|"invalid";departments:Dept[];reason:string;agreement:boolean;learned:Dept[];confidence:"agreement"|"learned_only"|"uncertain"};
export function decide(input:string,artifact:V11ModelArtifact,prototypes:PrototypeModel,model:Model,thresholds:Thresholds):Decision{
 const review=(reason:string,learned:Dept[]=[]):Decision=>({state:"review",departments:[],reason,agreement:false,learned,confidence:"uncertain"});
 if(typeof input!=="string"||!input.trim()||input.length>8192||input.trim().split(/\s+/u).length>200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(input))return {...review("INPUT_LIMIT"),state:"invalid"};
 try{
 const old=decideV4(input,artifact,prototypes,{score:.12,margin:.02});
 if(old.state==="invalid")return {...review("INPUT_LIMIT"),state:"invalid"};
 const parsed=sourceSpans(input.trim());
 if(parsed.dangling||parsed.spans.length>24||parsed.groups>12)return review("UNACCOUNTED_SCOPE");
 const active=new Set<Dept>();let unresolved=false;
 for(const p of parsed.spans){
  const scores=predict(p.text,model);
  if(scores.uncertainty>=thresholds.uncertainty)unresolved=true;
  for(const d of DEPTS)if(scores.active[d]>=thresholds.active)active.add(d);
 }
 const learned=[...active].sort();
 // Mandatory safety/scope deferrals in V4 may not be overridden by a weak label.
 if(old.state!=="ready")return review("V4_DEFER",learned);
 if(unresolved||learned.length>2)return review("LEARNED_UNCERTAINTY",learned);
 // Disagreement is logged as aggregate research evidence, never self-training.
 if(!same(learned,old.departments))return review("MODEL_DISAGREEMENT",learned);
 return {state:"ready",departments:old.departments,reason:"DUAL_SIGNAL_AGREEMENT",agreement:true,learned,confidence:"agreement"};
 }catch{return review("INFERENCE_FAILURE");}
}
