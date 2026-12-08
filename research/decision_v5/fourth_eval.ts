import {buildFourth} from "./fourth_challenge.ts";
import {decideGraph,parseScopes} from "./graph_engine.ts";
import {normalizeV5} from "./concepts.ts";
import {sha256,same} from "../decision_phase_b/contracts.ts";
const xs=buildFourth();
const rows=xs.map(x=>{const d=decideGraph(x.text);const actual=d.state==="ready"?d.departments:"defer";return {...x,actual,reason:d.reason,ok:same(x.expected,actual)};});
function score(rs:typeof rows){const correct=rs.filter(r=>r.ok).length,ready=rs.filter(r=>r.actual!=="defer").length,wrong=rs.filter(r=>!r.ok&&r.actual!=="defer").length,review=rs.filter(r=>r.expected==="defer").length,reviewCorrect=rs.filter(r=>r.ok&&r.expected==="defer").length;return{n:rs.length,correct,exact:correct/rs.length,ready,wrong,precision:ready?(ready-wrong)/ready:null,review,reviewCorrect,reviewRecall:review?reviewCorrect/review:null,coverage:ready/rs.length};}
const all=score(rows);
const report={scope:"new same-author synthetic cases, no independent real-world evidence",hash:await sha256(JSON.stringify(xs)),all,language:Object.fromEntries([...new Set(rows.map(r=>r.language))].map(l=>[l,score(rows.filter(r=>r.language===l))])),bucket:Object.fromEntries([...new Set(rows.map(r=>r.bucket))].map(l=>[l,score(rows.filter(r=>r.bucket===l))])),gates:{exact95:all.exact>=.95,precision99:(all.precision??0)>=.99,review99:(all.reviewRecall??0)>=.99,coverage50:all.coverage>=.5}};
console.log("V5_FOURTH_REPORT "+JSON.stringify(report));
for(const e of rows.filter(r=>!r.ok))console.log("V5_FOURTH_ERROR "+JSON.stringify({...e,normal:normalizeV5(e.text),scopes:parseScopes(e.text).scopes}));
