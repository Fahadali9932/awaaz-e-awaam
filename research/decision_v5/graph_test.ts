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

Deno.test("locative subject must not absorb a later denial of the landmark",()=>{
 exact("Near the gas meter, the municipal pavement has broken apart. There is no gas fault.",["kmc"]);
 exact("Transformer ke neeche municipal waste ka dher pada hai. Transformer bilkul sahi chal raha hai.",["sswmb"]);
 exact("عمارت کے سامنے پانی کی پائپ لائن سے پانی نکل رہا ہے۔ عمارت کی کوئی شکایت نہیں ہے۔",["kwsc"]);
});
Deno.test("compound assets and completed repairs preserve current route",()=>{
 exact("The electric meter reading is incorrect but that issue has now been fixed. Separately the traffic signal is malfunctioning.",["kmc"]);
 exact("مین ہول کا ڈھکن غائب ہے۔",["kwsc"]);
 exact("A dead animal has not been removed.",["sswmb"]);
 exact("The public footbridge has damaged steps.",["kmc"]);
});
Deno.test("negated defects are not service deprivation",()=>{
 check(decideGraph("The gas pipe is not leaking.").state==="review","false fault");
 exact("Gas nahi aa rahi.",["ssgc"]);
});

Deno.test("polysemous current and reverse causal marker",()=>{
 exact("There is no current fault: construction lacks approved plans. Separately, the manhole cover is missing.",["kwsc"]);
 exact("پانی کی موٹر اس لیے نہیں چل رہی کیونکہ بجلی کی تقسیم والی لائن خراب ہے۔ پانی کی لائن ٹھیک ہے۔",["kelectric"]);
 exact("Sewer ki public line band hai, isi liye sarak par ganda pani aa gaya. Sarak tootne ki koi shikayat nahi, sewer saaf karain.",["kwsc"]);
});
