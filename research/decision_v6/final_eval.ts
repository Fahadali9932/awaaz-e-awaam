import {buildFinal} from "./final_oracle.ts";
import {decideV6} from "./graph_engine.ts";
import {decideGraph} from "../decision_v5/graph_engine.ts";
import {same,sha256,type Dept} from "../decision_phase_b/contracts.ts";
const xs=buildFinal(),rows=xs.map(x=>({...x,v5:decideGraph(x.text),v6:decideV6(x.text)}));
type K="v5"|"v6";
function metric(rs:typeof rows,k:K){const n=rs.length,ready=rs.filter(r=>r[k].state==="ready"),must=rs.filter(r=>r.expected==="defer");const ok=(r:typeof rows[number])=>same(r.expected,r[k].state==="ready"?r[k].departments:"defer")&&r[k].state!=="invalid";const correct=rs.filter(ok).length,good=ready.filter(ok).length,review=must.filter(ok).length;return{n,correct,exact:correct/n,ready:ready.length,wrongReady:ready.length-good,precision:ready.length?good/ready.length:null,review:must.length,reviewCorrect:review,reviewRecall:must.length?review/must.length:null,coverage:ready.length/n};}
const compare=(rs:typeof rows)=>({v5:metric(rs,"v5"),v6:metric(rs,"v6")});
const all=compare(rows);
const gates={exact95:all.v6.exact>=.95,precision99:(all.v6.precision??0)>=.99,review99:(all.v6.reviewRecall??0)>=.99,coverage50:all.v6.coverage>=.5};
const report={scope:Deno.args[0]?"previously inspected synthetic base scenarios, no independent human evidence":"precommitted same-author synthetic base scenarios, no independent human evidence",candidate:Deno.args[0]??"42dfbed62d5c9e14c43e299df7f84cf54e20596b",oracle:"94ed68a1bdba69ee93797ad89650c0ad6a93ff74",hash:await sha256(JSON.stringify(xs)),all,byBucket:Object.fromEntries([...new Set(rows.map(x=>x.bucket))].map(b=>[b,compare(rows.filter(r=>r.bucket===b))])),byLanguage:Object.fromEntries([...new Set(rows.map(x=>x.language))].map(b=>[b,compare(rows.filter(r=>r.language===b))])),gates,productionAuthorized:false};
console.log("V6_FINAL_REPORT "+JSON.stringify(report));
for(const r of rows){if(!same(r.expected,r.v6.state==="ready"?r.v6.departments:"defer"))console.log("V6_FINAL_ERROR "+JSON.stringify({id:r.id,expected:r.expected,actual:r.v6.state==="ready"?r.v6.departments:"defer",reason:r.v6.reason}));}
if(!Object.values(gates).every(Boolean)&&!Deno.args.includes("--diagnostic"))Deno.exit(2);
