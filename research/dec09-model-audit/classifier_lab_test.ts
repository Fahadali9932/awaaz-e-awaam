import {classify} from "./classifier_lab.ts";
function assert(x:unknown,m:string){if(!x)throw Error(m)}
Deno.test("known spelling regression",()=>{assert(classify("light ni arhi","baseline").review,"archived baseline mismatch");assert(classify("light ni arhi","candidate").display==="K-Electric","candidate mismatch")});
Deno.test("known normalized variant",()=>{assert(classify("light nhi aarahi","baseline").display==="K-Electric","baseline mismatch")});
Deno.test("blank invalid; unknown complaint held",()=>{let thrown=false;try{classify(" ","baseline")}catch{thrown=true}assert(thrown,"blank accepted");for(const m of ["baseline","candidate"] as const){assert(classify("mera mobile kharab hai screen replace karni hai",m).review,"out of scope routed")}});
Deno.test("department cap and review contract",()=>{for(const m of ["baseline","candidate"] as const){const d=classify("gas supply band hai, transformer kharab hai aur road toot gayi hai",m);assert(d.departments.length<=2,"cap exceeded");assert(d.review?d.departments.length===0:d.departments.length>0,"invalid contract")}});
