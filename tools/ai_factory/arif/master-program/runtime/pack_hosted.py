"""Build a hosted deployment package from the verified immutable lightweight runtime.
The endpoint is staging-only, accepts no complaint payload, and performs no database writes.
"""
import base64,json,hashlib
from pathlib import Path
R=Path('runtime-verification')
O=Path('hosted-model-package');O.mkdir(exist_ok=True)
report=json.loads((R/'light-report.json').read_text())
cfg=json.loads((R/'config.json').read_text())
assert report['performanceEligible'] and report['token_mismatches']==report['decision_mismatches']==0
assert report['research_gate']['candidate_sha256']=='922fa9e086f45e3798158209448e2d4be12c2b92c2177e5d919587dffa1b5fb8'
kernel=(R/'kernel.wasm').read_bytes()
assert kernel[:4]==b'\0asm' and len(kernel)==report['model_bytes']
hashval=hashlib.sha256(kernel).hexdigest()
def put(n,s):(O/n).write_text(s,encoding='utf-8')
b64=base64.b64encode(kernel).decode()
names=[]
for i,k in enumerate(range(0,len(b64),196608)):
 name=f'weights-{i:02}.ts';names.append(name)
 put(name,'export default '+json.dumps(b64[k:k+196608])+';\n')
put('kernel.ts',''.join(f'import part{i} from "./{name}";\n' for i,name in enumerate(names))+'export const encoded=['+','.join(f'part{i}' for i in range(len(names)))+'].join("");\nexport const digest="'+hashval+'";\n')
put('config.json',json.dumps({'original':{'vocab':cfg['original']['vocab'],'policy':cfg['original']['policy']},'candidate':{'vocab':cfg['candidate']['vocab'],'policy':cfg['candidate']['policy']},'departments':cfg['departments']},separators=(',',':')))
source=Path('tools/ai_factory/arif/master-program/runtime/verify_light.ts').read_text()
body=source[source.index('const ex=instance.exports'):source.index('async function evaluate')]
body=body.replace('Unsupported token count for this offline prototype','Unsupported token count')
# Preserve the exact math and decision policy used by the parity harness.
decision=source[source.index(' const old=run(oe,'):source.index(' const maxError=')]
header="""import { blake2s } from "npm:@noble/hashes@1.8.0/blake2s";
import cfg from "./config.json" with {type:"json"};
import {encoded,digest} from "./kernel.ts";
export const MODEL_SHA="922fa9e086f45e3798158209448e2d4be12c2b92c2177e5d919587dffa1b5fb8";
const bin=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bin)),b=>b.toString(16).padStart(2,"0")).join("");
if(actual!==digest)throw Error("Model integrity verification failed");
const {instance}=await WebAssembly.instantiate(bin,{math:{exp:Math.exp,log:Math.log}});
"""
put('runtime.ts',header+body+"""
export function classify(text:string){
 if(typeof text!=="string"||!text.trim()||text.length>16000||text.trim().split(/\\s+/u).length>200)throw Error("Invalid complaint");
 const oe=tokenize(text,cfg.original.vocab),ce=tokenize(text,cfg.candidate.vocab);
"""+decision+"""
 return {predicted,review,confidence:Math.max(...s),probabilities:Object.fromEntries(cfg.departments.map((d:string,i:number)=>[d,s[i]])),modelVersion:"final20k-stage2",modelSha:MODEL_SHA};
}
export function linearMemoryBytes(){return ex.memory.buffer.byteLength}
""")
fixtures=json.loads((R/'fixtures.json').read_text())
# Fixed known samples; never ingest real citizen text through the staging health endpoint.
cases=[]
for group in ['direct','long_dual','pattern','safety']:
 group_rows=[f for f in fixtures if f['group']==group]
 for f in group_rows[:3]:
  cases.append({'text':f['text'],'predicted':f['prediction']['predicted'],'review':f['prediction']['review']})
put('selftest.json',json.dumps(cases,ensure_ascii=False,separators=(',',':')))
put('index.ts',"""import {classify,MODEL_SHA,linearMemoryBytes} from "./runtime.ts";
import fixtures from "./selftest.json" with {type:"json"};
let cached: {ok:boolean;model_sha:string;cases:number;matched:number;mean_ms:number;p95_ms:number;linear_memory_bytes:number}|null=null;
function selftest(){
 const times:number[]=[];let matched=0;
 for(const f of fixtures){
  const t=performance.now(),p=classify(f.text);times.push(performance.now()-t);
  if(p.review===f.review&&JSON.stringify(p.predicted)===JSON.stringify(f.predicted))matched++;
 }
 times.sort((a,b)=>a-b);
 return {ok:matched===fixtures.length,model_sha:MODEL_SHA,cases:fixtures.length,matched,mean_ms:times.reduce((a,b)=>a+b,0)/times.length,p95_ms:times[Math.ceil(.95*times.length)-1],linear_memory_bytes:linearMemoryBytes()};
}
Deno.serve(req=>{
 if(req.method!=="GET"&&req.method!=="HEAD")return new Response("Method not allowed",{status:405});
 try{cached??=selftest();return new Response(req.method==="HEAD"?null:JSON.stringify(cached),{status:cached.ok?200:503,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});}
 catch{return new Response(JSON.stringify({ok:false}),{status:503,headers:{"Content-Type":"application/json"}});}
});
""")
put('local-test.ts',"""import {classify} from "./runtime.ts";
const a=JSON.parse(await Deno.readTextFile("runtime-verification/fixtures.json"));
let mismatches=0,unsafe=0;const times:number[]=[];
for(const f of a){const t=performance.now(),p=classify(f.text);times.push(performance.now()-t);
if(p.review!==f.prediction.review||JSON.stringify(p.predicted)!==JSON.stringify(f.prediction.predicted))mismatches++;
if(f.needs_review&&!p.review)unsafe++;}
times.sort((a,b)=>a-b);
console.log("HOSTED_PACKAGE_TEST "+JSON.stringify({n:a.length,mismatches,unsafe,mean_ms:times.reduce((a,b)=>a+b,0)/times.length,p95_ms:times[Math.ceil(.95*times.length)-1]}));
if(mismatches)throw Error("Packaged runtime mismatch");
""")
manifest={'model_sha':report['research_gate']['candidate_sha256'],'kernel_sha256':hashval,'files':[{ 'name':p.name,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'bytes':p.stat().st_size} for p in sorted(O.iterdir())], 'production_activation':False,'purpose':'staging synthetic runtime check, no citizen data or database writes'}
put('manifest.json',json.dumps(manifest,indent=2)+'\n')
print('HOSTED_PACKAGE '+json.dumps({'model_sha':manifest['model_sha'],'kernel_sha256':hashval,'files':len(manifest['files']),'bytes':sum(x['bytes'] for x in manifest['files'])}))
