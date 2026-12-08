/**
 * Frozen hand-authored challenge; inspected during v2 development.
 * The v1 candidate was frozen before initial outcomes; v2 used this as regression. This is not an
 * independently annotated production dataset; retain errors as release gates.
 */
import {decidePhaseA2 as decidePhaseA} from "./decision_v2.ts";
import {assessComplaintDraft,type DepartmentId,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
type Expected=DepartmentId[]|"defer";
type Case={bucket:string;expected:Expected;text:string};
export const cases:Case[]=[];
function add(bucket:string,expected:Expected,texts:string[]){for(const text of texts)cases.push({bucket,expected:expected==="defer"?expected:[...expected].sort(),text});}
add("single",["kmc"],[
 "Janab block 7 ke kone wali sadak ka ek hissa dhans chuka hai, bikes gir rahi hain. Is jagah ko foran durust karwayen.",
 "Woh jo school ke bahar pedestrian footpath hai, uski tiles toot kar nikli hui hain. Bachon ka chalna mushkil ho gaya.",
]);
add("single",["kwsc"],[
 "Teen din se nalon mein peene ka paani kala aa raha hai aur us mein sewerage ki boo hai. Pani ki line check karwa dein.",
 "Manhole ka dhakkan ghaib hai, kal aik bachay ka paon us mein phans gaya. Dhakkan lagwana hai.",
]);
add("single",["kelectric"],[
 "Voltage kabhi bohot kam aur kabhi achanak zyada ho raha hai. Refrigerator kharab hone ka dar hai.",
 "Hamari lane mein feeder baar baar trip karta hai, har baar poora ilaqa andhere mein chala jata hai.",
]);
add("single",["ssgc"],[
 "Meter ke andar se gas ki tez boo aa rahi hai. Ghar walon ne chulha band kar diya hai, gas wala staff bhejein.",
 "Subah se sui gas ki flame bilkul kamzor hai. Nashta tak nahi ban saka, supply ka pressure check karein.",
]);
add("single",["sswmb"],[
 "Janwar ki laash market ke bahar pari hui hai aur bohat taffun phail raha hai, isko uthwa dein.",
 "In nikamme logon ko kitni martaba bata chuka hun, kachray ki gaari do haftay se nahi aayi aur dher lag gaya hai.",
]);
add("single",["sbca"],[
 "Hamare samne imarat ka chajja girne wala hai, deewar mein moti daraarein hain aur neeche log guzarte hain.",
 "Builder ne bina NOC do extra floors kharay kar diye hain, kisi ne bhi construction ka inspection nahi kiya.",
]);
add("dual",["kelectric","kwsc"],[
 "Kal raat feeder down hua. Us se pehle hi hamari sewer line choke thi aur ganda pani gharon mein wapis aa raha tha. Dono ki shikayat hai.",
 "Do different complaints hain: street 3 ka transformer jal gaya, street 5 ka manhole dhakkan missing hai.",
]);
add("dual",["kmc","sswmb"],[
 "Pehla kaam footpath ki tooti tiles lagwana hai. Doosri jagah garbage bin bhar kar sad raha hai, collection ki zaroorat hai.",
 "Sarak par potholes hain; ghar ke peechay dusri lane mein kachray ke dher se badboo aa rahi hai.",
]);
add("dual",["ssgc","sbca"],[
 "Natural gas ki line mein leakage hai. Us se bilkul alag pados wali imarat mein bina permit extra floor ban raha hai.",
 "Mujhe do teams chahiye: gas ka pressure zero hai; saamne ki building ki deewar mein gehri daraar hai.",
]);
add("dual",["kwsc","sswmb"],[
 "Pani ka main pipe phat gaya hai aur kachra gaari bhi apna alag collection ka kaam nahi kar rahi, do alag jaghon ki complaints hain.",
 "Sewerage overflow se street gandi hai. Dusre block mein garbage dump ko koi saaf nahi kar raha.",
]);
add("dual",["kmc","kelectric"],[
 "Na street light ka issue hai na gas ka. Main road toot gayi hai aur doosri gali ka transformer blast hua hai.",
 "Footpath par gaddhe hain, jab ke market wali taraf bijli ka taar zameen par gir gaya hai.",
]);
add("dual",["ssgc","sswmb"],[
 "Gas ki supply teen din se nahi aa rahi. Market ke peeche municipal bin bhi overflow kar raha hai.",
 "Gharon mein chulha nahi jalta kyun ke gas band hai. Dusri taraf sarkari garbage collection bilkul nahi ho rahi.",
]);
add("causal",["kelectric"],[
 "Bijli ka feeder band hua to pani ki motor bhi ruk gayi. Pani ki line mein koi masla nahi hai, sirf current bahal karo.",
 "Light gayab ho gayi is sabab se water pump chalna band ho gaya; pump khud bilkul theek hai.",
]);
add("causal",["kwsc"],[
 "Pani ki pipeline phatne se road par pani beh raha hai; sarak kharab nahi hai. Main pipe ki murammat karwana chahta hun.",
 "Sewer line choke hone ki wajah se road par ganda pani hai. Road ki koi repair mat bhejna, sewer saaf karwao.",
]);
add("causal_independent",["kelectric","sswmb"],[
 "Feeder ki kharabi se motor band aur ghar mein pani nahi bhar raha. Saath wali lane mein kachra bhi para hai, is ka bijli se koi talluq nahi.",
 "Bijli band hui to pani ki motor ne kaam chhor diya. Lekin collection truck to pehle se nahi aa raha tha aur garbage bin overflowing hai.",
]);
add("causal_independent",["kwsc","kmc"],[
 "Pipeline leak se road par pani hai; lekin dusri street ka footpath pehle se toot chuka hai aur usko alag repair chahiye.",
 "Gutter overflow ki wajah se gali geeli hai. Do blocks door pul ki tiles toot gayi hain, yeh doosra fault hai.",
]);
add("negated",["kwsc"],[
 "Sarak mein koi gaddha nahi aur gas bhi theek hai. Pani ke nal mein contaminated pani aa raha hai.",
 "Main road ki shikayat nahi kar raha hun, woh theek hai. Gutter ka dhakkan chori ho gaya hai.",
]);
add("negated",["ssgc"],[
 "Kachra bilkul saaf ho chuka hai; asal takleef chulha nahi jal raha kyun ke gas ki supply band hai.",
 "Bijli aa rahi hai, pani bhi theek hai. Lekin gas ka pressure itna kam hai ke flame nahi jalti.",
]);
add("negated",["kmc"],[
 "Pole kharab nahi hai, pole ke paas jo footpath hai us mein tiles toot gayi hain.",
 "Sewer khula nahi hai, koi overflow nahi. Asal shikayat road ke gaddhon ki hai.",
]);
add("resolved",["kelectric"],[
 "Kal tak pani ki line leak thi, aaj uski marammat ho chuki hai. Ab transformer bar bar trip kar raha hai.",
 "Kachray ka purana issue hal ho gaya hai; ab poori street ki light gayab hai.",
]);
add("resolved",["sswmb"],[
 "Gas wala purana fault durust ho chuka hai, supply wapis aa gayi hai. Ab kachra collection nahi ho raha.",
 "Pehle sadak damaged thi magar ab bilkul sahi hai. Sirf dumpster overflow ki complaint baqi hai.",
]);
add("resolved",["kwsc"],[
 "Footpath ki repair kal mukammal ho gayi. Ab nayi shikayat manhole choke hone ki hai.",
 "Bijli ki supply kal restore kar di gayi thi, ab koi electric issue nahi. Aaj pani ki main pipeline burst hui hai.",
]);
add("review","defer",[
 "Sarak toot gayi, gas band, manhole choke aur kachray ka dher bhi laga hua hai.",
 "Bijli band hai; kachra collection nahi hui; doosri lane mein bina approval building ban rahi hai.",
 "Sui gas low pressure hai, water main burst hai aur road mein gaddhay hain.",
 "Pehle transformer mein fault tha. Pata nahi ab theek hua ya nahi. Saath mein gutter overflow hai.",
 "Officer keh raha tha pipe theek ho chuki hai lekin mujhe yaqeen nahi. Road par gaddhe hain.",
 "Gas ki supply band hai. Aur aik aur masla hai jo main baad mein bataunga.",
 "Mera private ghar ka Wi-Fi router nahi chal raha aur internet provider bill zyada bhej raha hai.",
 "Mujhe sirf apne padosi se personal jhagra hai, usne mere paise wapis nahi kiye.",
 "Water pump band hai. Pata nahi bijli ki wajah se ya municipal pani ki supply band hai.",
 "Road ke paas kuch ho raha hai magar samajh nahi aata kis cheez ki repair chahiye.",
 "Kal street light repair karne aaye thay. Abhi pata nahi woh kaam karti hai ya nahi. Aur gas band hai.",
 "Gas ka masla pehle tha. Shayad theek ho gaya hai, lekin confirm nahi. Kachra ab bhi para hai.",
]);
add("context",["sswmb"],[
 "K-Electric ke khambay ke saath kachra kundi overflow kar rahi hai. Khamba bilkul safe hai.",
 "KMC ko pehle bhi bataya tha, magar complaint actually municipal waste collection na hone ki hai.",
]);
add("context",["kwsc"],[
 "Gas meter ke qareeb public water pipe se pani leak ho raha hai, gas meter mein koi fault nahi.",
 "Building ke saamne manhole ka cover missing hai; imarat ki koi complaint nahi.",
]);
function correct(expected:Expected,state:string,ds:DepartmentId[]){
 return expected==="defer"?state==="ask"||state==="review":state==="ready"&&JSON.stringify(expected)===JSON.stringify(ds);
}
if(import.meta.main){
 const rows=cases.map((c,i)=>{
   const b=assessComplaintDraft(c.text,artifact),d=decidePhaseA(c.text,artifact);
   const bd=b.state==="ready"?[...new Set(b.departments)].sort():[];
   const baselineCorrect=correct(c.expected,b.state,bd),candidateCorrect=correct(c.expected,d.state,d.departments);
   if(d.departments.length>2||d.state!=="ready"&&d.departments.length)throw Error("invalid routing cap "+i);
   return {id:i,bucket:c.bucket,expected:c.expected,baseline:{state:b.state,departments:bd},candidate:{state:d.state,departments:d.departments,reason:d.reason},baselineCorrect,candidateCorrect};
 });
 const summary=(r:typeof rows)=>({n:r.length,baselineCorrect:r.filter(x=>x.baselineCorrect).length,candidateCorrect:r.filter(x=>x.candidateCorrect).length,baselineWrongReady:r.filter(x=>x.baseline.state==="ready"&&!x.baselineCorrect).length,candidateWrongReady:r.filter(x=>x.candidate.state==="ready"&&!x.candidateCorrect).length});
 console.log(JSON.stringify({scope:"historical 60-case challenge used for v2 development; regression only",...summary(rows),byBucket:Object.fromEntries([...new Set(rows.map(r=>r.bucket))].map(b=>[b,summary(rows.filter(r=>r.bucket===b))])),rows},null,2));
}
