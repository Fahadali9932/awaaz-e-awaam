/** Compare a separately committed synthetic behavioral oracle.
 * Evaluate clean base scenarios separately from correlated nuisance variants.
 * No tuning or model selection on this first-pass evaluation.
 */
import {buildControlled} from "./controlled_oracle.ts";
import {decideV6,parseScopes} from "./graph_engine.ts";
import {decideGraph} from "../decision_v5/graph_engine.ts";
import {normalizeV6} from "./concepts.ts";
import {sha256,same,type Dept} from "../decision_phase_b/contracts.ts";
type O={state:string;departments:Dept[]};
type K="v5"|"v6";
const xs=buildControlled();
const rows=xs.map(x=>{const a=decideGraph(x.text),b=decideV6(x.text);return {...x,v5:a,v6:b};});
const route=(d:O)=>d.state==="ready"?d.departments:"defer";
const ok=(r:typeof rows[number],k:K)=>r[k].state!=="invalid"&&same(r.expected,route(r[k]));
function metric(rs:typeof rows,k:K){const n=rs.length,ready=rs.filter(r=>r[k].state==="ready"),review=rs.filter(r=>r.expected==="defer"),correct=rs.filter(r=>ok(r,k)).length,good=ready.filter(r=>ok(r,k)).length,reviewed=review.filter(r=>ok(r,k)).length;return {n,correct,exact:n?correct/n:null,ready:ready.length,wrongReady:ready.length-good,precision:ready.length?good/ready.length:null,review:review.length,reviewCorrect:reviewed,reviewRecall:review.length?reviewed/review.length:null,coverage:n?ready.length/n:null};}
const compare=(rs:typeof rows)=>({v5:metric(rs,"v5"),v6:metric(rs,"v6")});
const clean=rows.filter(r=>r.variant==="clean"),map=new Map(clean.map(r=>[r.baseId,r]));
const pairs=rows.filter(r=>r.variant!=="clean");
const invariance=Object.fromEntries((["v5","v6"] as K[]).map(k=>[k,{n:pairs.length,consistent:pairs.filter(r=>same(route(r[k]),route(map.get(r.baseId)![k]))).length,bothCorrect:pairs.filter(r=>ok(r,k)&&ok(map.get(r.baseId)!,k)).length}]));
const all=compare(rows),base=compare(clean),gates={exact95:(base.v6.exact??0)>=.95,precision99:(base.v6.precision??0)>=.99,review99:(base.v6.reviewRecall??0)>=.99,coverage50:(base.v6.coverage??0)>=.5,allVariantsExact95:(all.v6.exact??0)>=.95,allVariantsPrecision99:(all.v6.precision??0)>=.99,allVariantsReview99:(all.v6.reviewRecall??0)>=.99,allVariantsCoverage50:(all.v6.coverage??0)>=.5};
console.log("V6_CONTROLLED "+JSON.stringify({scope:"same-author synthetic; novel wording but overlapping civic concepts; correlated nuisance variants, not independent human validation",oracleCommit:"f8b8a52db19694e085c37837e1d4335466dd861f",hash:await sha256(JSON.stringify(xs)),all,base,byVariant:Object.fromEntries([...new Set(rows.map(r=>r.variant))].map(v=>[v,compare(rows.filter(r=>r.variant===v))])),byBucket:Object.fromEntries([...new Set(rows.map(r=>r.bucket))].map(v=>[v,compare(clean.filter(r=>r.bucket===v))])),byLanguage:Object.fromEntries([...new Set(rows.map(r=>r.language))].map(v=>[v,compare(clean.filter(r=>r.language===v))])),invariance,gates,productionAuthorized:false}));
for(const r of clean.filter(r=>!ok(r,"v6")))console.log("V6_CONTROLLED_ERROR "+JSON.stringify({id:r.id,text:r.text,bucket:r.bucket,expected:r.expected,actual:route(r.v6),reason:r.v6.reason,normal:normalizeV6(r.text),scopes:parseScopes(r.text).scopes}));
