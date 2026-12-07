// Actual frozen classifier profiling and export of synthetic feature vectors.
import {extractV11Features,predictV11RawProbabilities,assessComplaintDraft,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const m=model as unknown as V11ModelArtifact;
const examples=[
  "bijli band hai", "paani ki main line phat gayi hai", "gas pressure kam hai",
  "road mein gehra khadda hai", "kachra nahi uthaya ja raha", "building ki deewar mein daraar hai",
  "bijli nahi aa rahi jis ki wajah se pani ki motor band hai",
  "gutter ka dhakkan gayab hai aur bijli ka taar toot gaya hai",
  "road kharab hai gas leak hai aur kachra jama hai",
  "gas leak nahi hai lekin sewerage ka pani gali mein hai",
  "road theek ho gayi hai magar transformer abhi kharab hai",
  "mujhe passport renew karwana hai",
  "Korangi sector mein transformer se chingari nikal rahi hai aur gharon mein voltage bohot kam hai kal se koi staff nahi aaya",
  "hamare ilaqay ki main water supply pipeline phat gayi hai pani road par beh raha hai motor theek hai lekin public supply nahi aa rahi",
  "kachra kundi ka overflow hai aur footpath ki tiles bhi toot gayi hain bachon ko school tak jane mein mushkil hai",
  "kal gas ka masla theek ho gaya tha lekin ab building ki chhat se plaster gir raha hai aur pillar mein gehri daraar hai",
  ("hamare ilaqay mein public water supply band hai aur main pipeline se pani leak ho raha hai ".repeat(5)).trim(),
  ("bijli ka transformer kharab hai aur taar latak rahe hain road par sirf taar ki wajah se khatra hai ".repeat(8)).trim(),
];
const F=Object.keys(m.word_vocab).length+Object.keys(m.char_vocab).length;
const folds:{dept:number,coef:number[],intercept:number,a:number,b:number}[]=[];
m.classifiers.forEach((c,d)=>{
 if(c.calibrated?.length){for(const f of c.calibrated)folds.push({dept:d,coef:f.coef,intercept:f.intercept[0]??0,a:f.a,b:f.b});}
 else if(c.coef&&c.intercept)folds.push({dept:d,coef:c.coef,intercept:c.intercept[0]??0,a:-1,b:0});
 else throw Error("unsupported classifier artifact");
});
if(m.departments.length!==6||folds.some(x=>x.coef.length!==F)||F>100000||folds.length>64)throw Error("model dimensions");
const features=examples.map(x=>extractV11Features(x,m));
const probs=features.map(f=>predictV11RawProbabilities(f,m));
const D=m.departments.length,K=folds.length,N=examples.length;
const count=4+K*(4+F)+N*(F+D);
const buf=new ArrayBuffer(count*8);const v=new DataView(buf);let off=0;
const put=(x:number)=>{if(!Number.isFinite(x))throw Error("nonfinite");v.setFloat64(off,x,true);off+=8;};
[F,K,N,D].forEach(put);
for(const f of folds){[f.dept,f.intercept,f.a,f.b].forEach(put);f.coef.forEach(put);}
for(let i=0;i<N;i++){features[i].forEach(put);m.departments.forEach(d=>put(probs[i][d]));}
if(off!==buf.byteLength)throw Error("export length");
const quant=(a:number[],p:number)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*p)-1];
let sink=0;
function measure(fn:()=>number,iterations:number){
 for(let i=0;i<32;i++)sink+=fn();
 const times=[];for(let i=0;i<iterations;i++){const t=performance.now();sink+=fn();times.push(performance.now()-t);}
 return {n:iterations,mean_ms:times.reduce((a,b)=>a+b,0)/times.length,p50_ms:quant(times,.5),p95_ms:quant(times,.95)};
}
// Source-level cost derived before timing; not hardware instruction counts.
const predicted=features.map((f,i)=>{
 const Z=f.reduce((s,x)=>s+(x!==0?1:0),0);
 const text=examples[i].toLowerCase().normalize("NFKD").replace(/\p{M}/gu,"").trim();
 const words=text.match(/[\p{L}\p{N}_]{2,}/gu)||[];
 const chars=text.split(/\s+/).filter(Boolean).reduce((s,w)=>s+[3,4,5].reduce((a,n)=>a+Math.max(0,Array.from(w).length+3-n),0),0);
 return {id:i,words:examples[i].split(/\s+/).length,characters:examples[i].length,word_ngram_candidates:Math.max(0,2*words.length-1),char_ngram_candidates:chars,nonzero:Z,feature_scans:F*K,multiply_add_pairs:Z*K,sigmoid_calls:K,feature_vector_bytes:F*8,coefficient_payload_bytes:F*K*8,logical_feature_reads_bytes:F*K*8,logical_nonzero_coefficient_reads_bytes:Z*K*8};
});
const rows=predicted.map((p,i)=>({...p,
 feature_extraction:measure(()=>extractV11Features(examples[i],m)[0],80),
 raw_kernel:measure(()=>predictV11RawProbabilities(features[i],m)[m.departments[0]],200),
 full_draft:measure(()=>assessComplaintDraft(examples[i],m).state.length,40)
}));
const result={dimensions:{features:F,folds:K,departments:D,cases:N},runtime:Deno.version,model_version:m.version,rows,sink,scope:"synthetic fixed cases; actual frozen TypeScript functions; timings exclude HTTP and FST; raw kernel only in native simulator"};
if(Deno.args.length!==1)throw Error("expected output directory");
await Deno.writeFile(Deno.args[0]+"/kernel.bin",new Uint8Array(buf));
await Deno.writeTextFile(Deno.args[0]+"/deno-profile.json",JSON.stringify(result,null,2));
console.log("PHASE_C_DENO",JSON.stringify({dimensions:result.dimensions,raw_p50_mean_ms:rows.reduce((a,r)=>a+r.raw_kernel.p50_ms,0)/N,full_p50_mean_ms:rows.reduce((a,r)=>a+r.full_draft.p50_ms,0)/N}));
