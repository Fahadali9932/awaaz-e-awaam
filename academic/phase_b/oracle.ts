import {assessComplaintDraft,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const rows=JSON.parse(await new Response(Deno.stdin.readable).text()) as string[];
const out=rows.map(text=>{
 const u=assessComplaintDraft(text,model as unknown as V11ModelArtifact);
 switch(u.state){
  case "invalid":return {state:u.state,departments:[],reason:u.reason};
  case "ask":return {state:u.state,departments:[],reason:u.question.id};
  case "review":return {state:u.state,departments:[],reason:u.reason};
  case "ready": {
   const ds=Array.from(new Set(u.departments)).sort();
   return u.prediction.needsReview||ds.length<1||ds.length>2||ds.some(d=>!["kmc","kwsc","kelectric","ssgc","sswmb","sbca"].includes(d))?{state:"review",departments:[],reason:"ROUTING_CAP"}:{state:"ready",departments:ds,reason:null};
  }
 }
});
console.log(JSON.stringify(out));
