import {routeGraph,verifyPartitions,feedbackPayload,quarantineFeedback,type FeedbackRecord} from "./contracts.ts";
import {buildTraining} from "./training_graph.ts";
import {buildEvaluation} from "./behavioral_eval_graph.ts";
import {train,version,validateVersion,selectResearchVersion,predict,controlledRetrain} from "./learner.ts";
function check(ok:unknown,msg:string){if(!ok)throw Error(msg);}
Deno.test("graph root, negation and independent three-department cap",()=>{
 const root={id:"a",dept:"kelectric",role:"active",family:"a"} as const;
 const effect={id:"b",dept:"kwsc",role:"consequence",family:"b",parent:"a"} as const;
 const negative={id:"c",dept:"kmc",role:"denied",family:"c"} as const;
 check(JSON.stringify(routeGraph([{text:"x",issues:[root,effect,negative]}]))==='["kelectric"]',"root");
 check(routeGraph([{text:"x",issues:[root,{...effect,role:"active",parent:undefined},{...negative,role:"active"}]}])==="defer","cap");
 check(routeGraph([{text:"x",issues:[root,{...negative,role:"uncertain"}]}])==="defer","uncertainty");
});
Deno.test("deterministic independent graph generation with no cross-split family or normalized text overlap",()=>{
 const a=buildTraining("train",96,1),b=buildTraining("calibration",96,2),c=buildEvaluation(96,3);
 check(verifyPartitions([a,b,c]).rows===288,"split");
 check(JSON.stringify(a)===JSON.stringify(buildTraining("train",96,1)),"determinism");
 check(c.filter(x=>x.pair).length===48,"metamorphic pairs");
 let rejected=false;try{verifyPartitions([a,a]);}catch{rejected=true;}check(rejected,"duplicate split");
});
Deno.test("quarantine rejects predictions, unsigned and tampered feedback, duplicates and obvious PII",async()=>{
 const key=await crypto.subtle.importKey("raw",new Uint8Array(32).fill(17),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
 const keys=new Map([["operator01",key]]);
 const valid:FeedbackRecord={eventId:"event001",source:"verified_resolution",text:"Sarak toot gayi hai.",departments:["kmc"],evidenceRef:"case001",redacted:true};
 const sign=async(r:FeedbackRecord):Promise<FeedbackRecord>=>({...r,approval:{signer:"operator01",signature:btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(feedbackPayload(r))))))}});
 const signed=await sign(valid);
 const result=await quarantineFeedback([signed,signed,{...signed,departments:["kwsc"]},{...signed,eventId:"event002",source:"model_prediction"},valid,await sign({...valid,eventId:"event003",text:"phone 03009999999"})],keys,new Set());
 check(result.accepted.length===1&&result.quarantine.length===5,"quarantine");
});
Deno.test("version integrity and rollback on failed evidence",async()=>{
 const rows=buildTraining("train",48,3),m=await train(rows,1),v=await version(m,null);
 check(await validateVersion(v),"version valid");
 check(!(await validateVersion({...v,modelHash:"0".repeat(64)})),"tamper");
 check(Object.values(predict("gas band hai",m).active).every(n=>n>=0&&n<=1),"scores bounded");
 const evidence={candidateId:v.id,datasetHash:"a".repeat(64),exact:.3,reviewRecall:1,wrongReadyFraction:0,coverage:.3,baselineExact:.6,syntheticOnly:true,independentHumanLabels:false};
 const result=await selectResearchVersion(null,v,evidence);
 check(result.selected===null&&!result.productionAuthorized,"rollback");
 let refused=false;try{await train(buildTraining("calibration",24,5),1);}catch{refused=true;}check(refused,"training partition gate");
});
 
import {compress,decompress} from "./compact.ts";
Deno.test("compact model verifies integrity and preserves probabilities",async()=>{
 const m=await train(buildTraining("train",96,36),2),c=await compress(m),d=await decompress(c);
 const a=predict("bijli band hai. Gas low pressure hai.",m),b=predict("bijli band hai. Gas low pressure hai.",d);
 for(const k of Object.keys(a.active) as (keyof typeof a.active)[])check(Math.abs(a.active[k]-b.active[k])<.001,"quantization drift");
 let bad=false;try{await decompress({...c,sha:"0".repeat(64)});}catch{bad=true;}check(bad,"compact tamper");
});
Deno.test("offline controlled retraining accepts only authenticated, non-overlapping bounded weak feedback",async()=>{
 const rows=buildTraining("train",48,31),prior=await version(await train(rows,1),null);
 const key=await crypto.subtle.importKey("raw",new Uint8Array(32).fill(19),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
 const r:FeedbackRecord={eventId:"operational001",source:"verified_resolution",text:"Synthetic contract test: the municipal drain requires repair.",departments:["kmc"],evidenceRef:"testonly001",redacted:true};
 const signature=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(feedbackPayload(r))))));
 const signed={...r,approval:{signer:"operator01",signature}};
 const result=await controlledRetrain(rows,[signed,{...signed,source:"model_prediction"}],new Map([["operator01",key]]),new Set(),prior,1);
 check(result.summary.used===1&&result.summary.quarantined===1&&result.version.previous===prior.id&&!result.productionAuthorized,"controlled retraining");
 check(result.version.trainingHash!==prior.trainingHash,"provenance hash");
});
