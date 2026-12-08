import {decideV6} from "./decision_v6/graph_engine.ts";
export const V6_REVISION="894dbd81022892127c9330e7445ae6a6f7c7afe9";
export const V6_POLICY="v6-agreement-only-review-first-v1";
const allowed=new Set(["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]);
export function v6Gate(text:string, legacy:readonly string[], legacyHold:boolean) {
  let departments:string[]=[];let review=true;
  let status:"agree"|"disagreement"|"candidate_review"|"legacy_review"|"unavailable"="unavailable";
  try {
    const d=decideV6(text);
    if(!Array.isArray(d.departments)||d.departments.length>2||new Set(d.departments).size!==d.departments.length||d.departments.some(x=>!allowed.has(x))||!["ready","review","invalid"].includes(d.state))throw Error("Invalid candidate result");
    departments=[...d.departments];review=d.state!=="ready"||!departments.length;
    const same=legacy.length===departments.length&&legacy.every(x=>departments.includes(x))&&new Set(legacy).size===legacy.length;
    status=legacyHold?"legacy_review":review?"candidate_review":same?"agree":"disagreement";
  }catch{status="unavailable";}
  return {departments,review,status};
}
export function v6Health(){
 const cases:[string,string[],boolean,string][]=[
 ["The transformer is damaged.",["kelectric"],false,"agree"],
 ["The water main burst.",["kwsc"],false,"agree"],
 ["The gas regulator is broken.",["ssgc"],false,"agree"],
 ["The road is damaged.",["kmc"],false,"agree"],
 ["Garbage is not collected.",["sswmb"],false,"agree"],
 ["The water main burst and separately the gas regulator is broken.",["kwsc","ssgc"],false,"agree"],
 ["Hello there.",["kwsc"],false,"candidate_review"],
 ["The water main burst.",["ssgc"],false,"disagreement"],
 ["The water main burst.",["kwsc"],true,"legacy_review"]
 ];
 const results=cases.map(([text,legacy,hold,expected])=>{const d=v6Gate(text,legacy,hold);return {expected,actual:d.status,pass:d.status===expected}});
 return {ok:results.every(r=>r.pass),revision:V6_REVISION,policy:V6_POLICY,matched:results.filter(r=>r.pass).length,cases:results.length,results};
}