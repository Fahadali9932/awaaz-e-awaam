import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { assessRun009 } from "../supabase/functions/_shared/run009/adapter.ts";
import { assessRun009Repaired } from "../supabase/functions/_shared/run009/repaired-adapter.ts";
import { evaluatePolicy } from "../supabase/functions/_shared/run009/archive/tools/ai_factory/run007/run010-policy.mjs";
import { assessComplaintDraft } from "../supabase/functions/_shared/v11-engine.ts";
const root = new URL("../supabase/functions/_shared/run009/", import.meta.url);
const bytes = fs.readFileSync(new URL("model.json",root));
assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),"de0cd9ac21c80ed298a494848a9eb519a32d9a506338e33d6a4ef9dafac1ca0b");
const model=JSON.parse(bytes);
const current=JSON.parse(fs.readFileSync(new URL("../supabase/functions/submit-classified-complaint/v11_model.json",import.meta.url)));
const cases=[
["road-short","humare ghar ke samne wali road toti hoi hi","kmc"],
["road-rain","humare ghar ke samne wali road toti hoi hi brish ka pani sara jama howa va hai guzarne tak mein mushkil hoti hai","kmc"],
["road-rain-normalized","humare ghar ke samne wali road toot hui hai barish ka pani jama hai","kmc"],
["road-sewer-control","road toot gayi hai aur sewer line bhi choke hai","kmc+kwsc"],
["gas-negative","light nhi aarahi na hi gas aarahi hai","kelectric+ssgc"],
["gas-explicit","light nahi aa rahi aur gas nahi aa rahi hai","kelectric+ssgc"],
["gas-positive-control","light nahi aa rahi magar gas aa rahi hai","kelectric"],
["water-implicit","Meri walida ki tabiyat theek nahi rehti aur ghar mein chotay bachay bhi hain. Hum roz subah jaldi uth kar baltian aur bartan tayar rakhte hain lekin nal kholne par kuch dair hawa nikalti hai aur uske baad bilkul khamoshi ho jati hai. Hamare parosiyon ka bhi yahi haal hai. Ghar ki tanki aur motor dono check karwa chukay hain un mein koi kharabi nahi nikli. Ab roz bahar se pani khareedna hamare bas ki baat nahi rahi.","kwsc"],
["water-explicit","nal se pani nahi aa raha hamare parosiyon ke ghar bhi pani nahi aa raha","kwsc"],
["water-quality","Pehle hamare ghar ke nal se bilkul saaf pani nikalta tha lekin ab jab bhi supply ka waqt hota hai shuru mein peelay rang ka pani aata hai aur kuch dair baad us mein ajeeb si boo mehsoos hoti hai. Humne apni tanki bhi saaf karwai aur ghar ki andar wali pipe bhi check karwai magar koi farq nahi para. Samne walay teen gharon mein bhi yahi shikayat hai. Humein shak hai ke supply mein kahin gandagi mil rahi hai. Pani ka sample le kar asal masla maloom karen.","kwsc"],
["water-quality-simple","nal se peelay rang ka badboo wala pani aa raha hai","kwsc"],
["resolved","kal gas band thi ab aa rahi hai","review"],
["causal","light nahi aa rahi jis ki wajah se ghar mein pani nahi aa raha","kelectric"],
["three","light nhi aarahi na hi gas aarahi hai or road bhi tooti hoi hia","review"],
["invalid","hi","review"],
["meter","meter kharab hai","review"],
["short-electricity","light ni arhi","kelectric"],
["long-electricity","humare ghar 5 din se bijli nhi aarahi meter ka bill bhi pay kiya hai transformer kharab hai","kelectric"],
["broken-lane","yar yahan hamari gali sari tuti howi ha pichle 2 saal se isko theek karen please","kmc"],
["three-utilities","pani ni arha aur light ni arhi aur ghar me kachra bohot hogya ha","review"]
];
const route=(u)=>u.state==="ready"&&!u.prediction.needsReview?u.departments.slice().sort().join("+"):"review";
let correct=0, baseline=0, mismatches=0, repairedCorrect=0, repairedUnsafe=0, repairedWrong=0;
for(const [id,text,expected] of cases){
 const actual=route(assessRun009(text)), old=route(assessComplaintDraft(text,current)), repaired=route(assessRun009Repaired(text));
 repairedCorrect+=+(repaired===expected); repairedUnsafe+=+(expected==="review"&&repaired!=="review"); repairedWrong+=+(expected!=="review"&&repaired!=="review"&&repaired!==expected);
 const ref=evaluatePolicy(text,model,{}), arena=ref.review?"review":ref.predicted.slice().sort().join("+");
 correct+=+(actual===expected);baseline+=+(old===expected);mismatches+=+(actual!==arena);
 console.log("RUN009_RELEASE_CASE "+JSON.stringify({id,expected,actual,arena,current:old,repaired}));
}
console.log("RUN009_RELEASE_RESULT "+JSON.stringify({n:cases.length,correct,baseline,parityMismatches:mismatches,repairedCorrect,repairedUnsafe,repairedWrong}));
assert.equal(mismatches,0,"Arena/production candidate parity");
assert.equal(repairedCorrect,cases.length,"Repaired candidate regression gate failed; do not activate either candidate");
