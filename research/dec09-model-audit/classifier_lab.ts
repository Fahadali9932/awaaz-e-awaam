import * as legacy from "./live/functions/_shared/v11-engine.ts";
import weights from "./live/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
import {v6Gate} from "./live/functions/submit-classified-complaint/v6_bundle/gate.ts";
import {decideV6 as repaired} from "./live/functions/submit-classified-complaint/v6_bundle/decision_v6/graph_engine_chain.ts";
import {applyV30_1RoutingGuard} from "./live/functions/_shared/v30_1-routing-guard.ts";
const names:Record<string,string>={kelectric:"K-Electric",kwsc:"KWSC",kmc:"KMC",ssgc:"SSGC",sswmb:"SSWMB",sbca:"SBCA"};
export type Mode="baseline"|"candidate";
export function classify(text:string,mode:Mode) {
 if(!text.trim()||text.trim().split(/\s+/u).length>200||text.length>4000)throw Error("Enter a complaint of 1–200 words (maximum 4,000 characters).");
 let labels:string[]=[];let hold=true;
 if(mode==="baseline"){
  const d=legacy.assessComplaintDraft(text,weights as any);labels=d.state==="ready"?d.departments:[];
  const guard=applyV30_1RoutingGuard(text,labels as any,undefined);if(guard.hold)labels=[];
  hold=v6Gate(text,labels,d.state!=="ready"||guard.hold).status!=="agree";
 }else if(mode==="candidate"){
  const d=repaired(text);labels=d.departments;
  const g=applyV30_1RoutingGuard(text,d.departments,undefined);
  const explained=new Set(d.scopes.filter(s=>s.role==="active"||s.role==="consequence").flatMap(s=>s.owners));
  const exception=d.state==="ready"&&d.reason==="POSTPOSED_CAUSAL_CHAIN"&&g.reason==="THREE_OR_MORE_POSSIBLE_DOMAINS"&&g.reviewCandidates.every(x=>explained.has(x))&&!/\b(?:teen|3|char|chaar|4|five|paanch|5|six|6)\s+(?:alag\s+|independent\s+|separate\s+)?(?:issues?|problems?|masl\w*|shikayat\w*)\b/iu.test(text);
  hold=d.state!=="ready"||(g.hold&&!exception);
 }else throw Error("Unknown model.");
 labels=[...new Set(labels)].sort();
 if(hold||labels.length===0||labels.length>2||labels.some(x=>!Object.hasOwn(names,x)))return {review:true,departments:[],display:"Under review"};
 return {review:false,departments:labels,display:labels.map(x=>names[x]).join(" + ")};
}
if(typeof document!=="undefined" && document.querySelector("#model-note")){
 const form=document.querySelector("form")!,input=document.querySelector("textarea")!,mode=document.querySelector("select")!,result=document.querySelector("#result")!,detail=document.querySelector("#model-note")!;
 mode.addEventListener("change",()=>{result.textContent="—";result.className="empty";detail.textContent=mode.value==="baseline"?"Archived combined routing logic; not a live submission.":"Experimental repaired V6; not approved for production.";});
 form.addEventListener("submit",event=>{event.preventDefault();try{const d=classify(input.value,mode.value as Mode);result.textContent=d.display;result.className=d.review?"review":"routed";}catch(e){result.textContent=e instanceof Error?e.message:"Classifier unavailable";result.className="error";}});
 document.querySelector("#clear")!.addEventListener("click",()=>{input.value="";result.textContent="—";result.className="empty";input.focus();});
}
