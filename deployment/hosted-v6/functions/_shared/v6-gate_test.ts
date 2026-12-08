import {applyV6Gate,v6Health} from "./v6-gate.ts";
import type {DepartmentId} from "./v6-frozen-v11.ts";
function assert(value:unknown,msg:string){if(!value)throw Error(msg);}
Deno.test("known hosted gate cases",()=>assert(v6Health().ok,JSON.stringify(v6Health())));
Deno.test("no route escalation or release of existing holds",()=>{
 const depts:DepartmentId[]=["kmc","kwsc","kelectric","ssgc","sswmb","sbca"];
 const xs=["Gas band hai.","Gas band hai aur pani nahi aa raha.","Electric feeder damaged, gas regulator leak, water main burst.","","Previous road issue resolved. Now gas pressure low.","I cannot confirm whether the gas main is leaking.","Public transformer overheated and the refuse truck skipped the block."];
 for(const t of xs)for(let bits=0;bits<64;bits++){
  const ds=depts.filter((_,i)=>bits&(1<<i));
  for(const held of [true,false]){
   const d=applyV6Gate(t,ds,held);
   assert(d.hold||(!held&&ds.length>0&&ds.length<=2&&ds.length===d.suggested.length&&ds.every(x=>d.suggested.includes(x))),"route escalation");
   assert(!held||d.hold,"released existing hold");
   assert(d.suggested.length<=2,"V6 cap");
  }
 }
});
