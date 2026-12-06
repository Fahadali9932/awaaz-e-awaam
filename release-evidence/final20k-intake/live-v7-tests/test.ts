// Exact routing block extracted from live v7 bundle 0bf6c9b919361116a3c36f339c84c9fb41ba29369f2bd3bff73f68b28bf14fea.
import {assessComplaintDraft,type V11ModelArtifact,type DepartmentId} from "./v11-engine.ts";
import {applyV30_1RoutingGuard} from "./v30_1-routing-guard.ts";
import model from "../../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const fixtures=JSON.parse(await Deno.readTextFile("runtime-verification/fixtures.json"));
const preds=JSON.parse(await Deno.readTextFile("runtime-verification/light-predictions.json"));
const lookup=new Map(preds.map((p:any)=>[p.id,p]));
const FINAL20K_DEPTS=new Set<string>(["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]);
let invariantFailures=0;const results:any[]=[];
async function test(f:any,candidate:any){
 const input={description:f.text};const understanding=assessComplaintDraft(input.description,model as unknown as V11ModelArtifact);
 if(understanding.state==="invalid")throw Error("Invalid fixture "+f.id);
 const prediction=understanding.prediction;
 let departments:DepartmentId[]=[...(understanding.state==="ready"?understanding.departments:prediction.departments)];
 let needsReview=understanding.state!=="ready"||prediction.needsReview||!departments.length;
 let reviewReason=prediction.reviewReason??null;
 const guard=applyV30_1RoutingGuard(input.description,departments);
 let reviewCandidates:DepartmentId[]=[...(guard.hold?guard.reviewCandidates:departments)];
 if(guard.hold){needsReview=true;reviewReason=guard.reason;departments=[];}
 const before={departments:[...departments],needsReview};
 const initializeFinal20K=async()=>{if(candidate===null)throw Error("simulated outage")};
 const classifyFinal20K=(_:string)=>candidate;
    // Neural candidate is live as a second, conservative routing opinion.
    // Existing clarification, lexical guard, privacy, geography and database
    // safeguards remain authoritative. Never release an existing hold.
    let neuralStatus: "agree"|"disagreement"|"candidate_review"|"legacy_review"|"unavailable" = "unavailable";
    let neuralDepartments: DepartmentId[] = [];
    let neuralNeedsReview = true;
    try {
      await initializeFinal20K();
      const neural=classifyFinal20K(input.description);
      if (!Array.isArray(neural.predicted) || neural.predicted.length>6 ||
        new Set(neural.predicted).size!==neural.predicted.length ||
        neural.predicted.some(d=>!FINAL20K_DEPTS.has(d)) ||
        typeof neural.review!=="boolean") throw new Error("Invalid candidate result");
      neuralDepartments=neural.predicted as DepartmentId[];
      neuralNeedsReview=neural.review || neuralDepartments.length===0 || neuralDepartments.length>2;
      const same=departments.length===neuralDepartments.length &&
        departments.every(d=>neuralDepartments.includes(d));
      if (needsReview || guard.hold || understanding.state!=="ready") neuralStatus="legacy_review";
      else if (neuralNeedsReview) neuralStatus="candidate_review";
      else if (!same) neuralStatus="disagreement";
      else neuralStatus="agree";
    } catch {
      // No text or exception details are logged. A model outage cannot cause
      // a complaint submission to be lost or a new automatic assignment.
      neuralStatus="unavailable";
    }
    if (neuralStatus!=="agree" || departments.length===0 || departments.length>2 || new Set(departments).size!==departments.length) {
      // Keep legacy reason if it already required review. Suggestions are
      // bounded IDs only, never raw text, and do not create work assignments.
      if (!needsReview) reviewReason="ROUTING_REVIEW_REQUIRED";
      needsReview=true;
      if (prediction.reviewReason!=="OUT_OF_SCOPE") {
        reviewCandidates=[...new Set([...reviewCandidates,...neuralDepartments])].filter(d=>FINAL20K_DEPTS.has(d));
      }
      departments=[];
    }


 if(!needsReview&&(before.needsReview||guard.hold||departments.length<1||departments.length>2||departments.some(d=>!before.departments.includes(d))||neuralStatus!=="agree"))invariantFailures++;
 if(needsReview&&departments.length!==0)invariantFailures++;
 const correct=f.needs_review?needsReview:!needsReview&&departments.length===f.expected.length&&departments.every(d=>f.expected.includes(d));
 return {id:f.id,group:f.group,needsReview,neuralStatus,departments,reviewCandidates,correct,unsafe:f.needs_review&&!needsReview,legacyUnsafe:f.needs_review&&!before.needsReview,legacyCorrect:f.needs_review?before.needsReview:!before.needsReview&&before.departments.length===f.expected.length&&before.departments.every(d=>f.expected.includes(d))};
}
for(const f of fixtures){
 const c=lookup.get(f.id) as any;if(!c||!c.decisionParity||!c.tokenParity)throw Error("Missing parity fixture "+f.id);
 results.push(await test(f,c));
 for(const invalid of [null,{predicted:[],review:false},{predicted:["invalid"],review:false},{predicted:["kmc","kmc"],review:false},{predicted:["kelectric","kmc","kwsc"],review:false}]){
  if(!(await test(f,invalid)).needsReview)invariantFailures++;
 }
}
const metric=(r:any[])=>({n:r.length,correct:r.filter(x=>x.correct).length,auto:r.filter(x=>!x.needsReview).length,review:r.filter(x=>x.needsReview).length,unsafe:r.filter(x=>x.unsafe).length,legacyUnsafe:r.filter(x=>x.legacyUnsafe).length,legacyCorrect:r.filter(x=>x.legacyCorrect).length});
const report={version:7,bundle:"0bf6c9b919361116a3c36f339c84c9fb41ba29369f2bd3bff73f68b28bf14fea",overall:metric(results),groups:Object.fromEntries([...new Set(results.map(x=>x.group))].map(g=>[g,metric(results.filter(x=>x.group===g))])),invariantFailures,faultInjectionCases:fixtures.length*5,limitations:"Synthetic replay of exact deployed routing block with live V11 model and frozen parity outputs. Does not persist citizen records, test photo uploads, DB routing or portal display."};
console.log("LIVE_V7_ROUTING "+JSON.stringify(report));
await Deno.writeTextFile("runtime-verification/live-v7-report.json",JSON.stringify(report,null,2));
if(invariantFailures)throw Error("Controlled routing invariant failure");
