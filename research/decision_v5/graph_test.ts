import {decideGraph,parseScopes} from "./graph_engine.ts";
import {normalizeV5} from "./concepts.ts";
function check(v:unknown,m:string){if(!v)throw Error(m);}
const exact=(text:string,ds:string[])=>{const r=decideGraph(text);check(r.state==="ready"&&JSON.stringify(r.departments)===JSON.stringify(ds.sort()),text+" => "+JSON.stringify(r));};
Deno.test("asset and fault must be linked; street lamps are municipal",()=>{
 exact("Street lamp damaged hai.",["kmc"]);
 exact("Gas service pipe burst.",["ssgc"]);
 exact("Water pipeline burst.",["kwsc"]);
});
Deno.test("causation in both directions",()=>{
 exact("Feeder fault hai, is wajah se water pump stopped.",["kelectric"]);
 exact("The water pump stopped because the electrical feeder is faulty.",["kelectric"]);
});
Deno.test("two distinct owners, three owner limit and uncertainty",()=>{
 exact("Gas stopped. Separately, water supply stopped.",["kwsc","ssgc"]);
 check(decideGraph("Gas stopped. Separately, water supply stopped. Separately, electricity stopped.").state==="review","cap");
 check(decideGraph("Gas stopped. Maybe water supply stopped.").state==="review","uncertain");
});
Deno.test("explicit denial and completion scope",()=>{
 exact("It is not true that gas stopped. Separately, electricity stopped.",["kelectric"]);
 exact("Previously gas stopped but repair completed. Separately, electricity stopped.",["kelectric"]);
});
Deno.test("Urdu punctuation and deterministic privacy-safe output",()=>{
 const n=normalizeV5("گیس بند ہے۔ پانی بند ہے۔");check(n.includes("۔")&&n.includes("gas")&&n.includes("water"),"normalization");
 const x="TEST_PRIVATE_8899 Gas stopped. Separately, water stopped.";
 const a=decideGraph(x);check(!JSON.stringify(a).includes("TEST_PRIVATE"),"raw leakage");
 check(JSON.stringify(a)===JSON.stringify(decideGraph(x)),"deterministic");
 check(parseScopes(x).scopes.length>0,"scope");
});
