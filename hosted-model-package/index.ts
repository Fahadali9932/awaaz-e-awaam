import {classify,MODEL_SHA,linearMemoryBytes} from "./runtime.ts";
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
