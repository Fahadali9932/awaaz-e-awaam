import {buildContrast} from "./contrast_oracle.ts";
import {decideV6} from "./graph_engine.ts";
import {decideGraph} from "../decision_v5/graph_engine.ts";
import {same,sha256,type Dept} from "../decision_phase_b/contracts.ts";
const xs=buildContrast(),rows=xs.map(x=>({...x,expected:x.expected as Dept[]|"defer",v5:decideGraph(x.text),v6:decideV6(x.text)}));
type K="v5"|"v6";
const route=(r:typeof rows[number],k:K)=>r[k].state==="ready"?r[k].departments:"defer";
const ok=(r:typeof rows[number],k:K)=>r[k].state!=="invalid"&&same(r.expected,route(r,k));
function metric(rs:typeof rows,k:K){const n=rs.length,ready=rs.filter(r=>r[k].state==="ready"),must=rs.filter(r=>r.expected==="defer"),correct=rs.filter(r=>ok(r,k)).length,good=ready.filter(r=>ok(r,k)).length,review=must.filter(r=>ok(r,k)).length;return{n,correct,exact:correct/n,ready:ready.length,wrongReady:ready.length-good,precision:ready.length?good/ready.length:null,review:must.length,reviewCorrect:review,reviewRecall:must.length?review/must.length:null,coverage:ready.length/n};}
const compare=(rs:typeof rows)=>({v5:metric(rs,"v5"),v6:metric(rs,"v6")});
const all=compare(rows),groups=Object.values(Object.groupBy(rows,r=>r.pair)).filter((g):g is typeof rows=>!!g);
if(groups.some(g=>g.length!==2||same(g[0].expected,g[1].expected)))throw Error("contrast oracle invalid");
const contrast=Object.fromEntries((["v5","v6"] as K[]).map(k=>[k,{n:groups.length,changed:groups.filter(g=>!same(route(g[0],k),route(g[1],k))).length,bothCorrect:groups.filter(g=>g.every(r=>ok(r,k))).length}]));
const gates={exact95:all.v6.exact>=.95,precision99:(all.v6.precision??0)>=.99,review99:(all.v6.reviewRecall??0)>=.99,coverage50:all.v6.coverage>=.5};
console.log("V6_CONTRAST_REPORT "+JSON.stringify({scope:Deno.args[0]?"inspected contrast regression; not fresh":"fresh same-author synthetic contrast pairs, not human independent evidence; possible scenario overlap",candidate:Deno.args[0]??"37d1e958dc8a99c4041a05fd50e77b3b3037e014",oracle:"5ecbcab700b73830147ac10cfa2891741289c108",hash:await sha256(JSON.stringify(xs)),all,contrast,byBucket:Object.fromEntries([...new Set(rows.map(x=>x.bucket))].map(b=>[b,compare(rows.filter(r=>r.bucket===b))])),gates,productionAuthorized:false}));
for(const r of rows.filter(r=>!ok(r,"v6")))console.log("V6_CONTRAST_ERROR "+JSON.stringify({id:r.id,expected:r.expected,actual:route(r,"v6"),reason:r.v6.reason}));
if(!Object.values(gates).every(Boolean)&&!Deno.args.includes('--diagnostic'))Deno.exit(2);
