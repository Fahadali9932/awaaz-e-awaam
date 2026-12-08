import {decideV6} from "./v6-graph.ts";
import type {DepartmentId} from "./v6-frozen-v11.ts";
export const V6_SOURCE="328a59682c36a8d2fc8f9b59c7f9b70e2df38d4b";
export const V6_POLICY="v6-additional-agreement-gate-v1";
export function applyV6Gate(text:string,existing:DepartmentId[],held:boolean){
 const result=decideV6(text);
 const suggested=result.departments;
 const agrees=result.state==="ready"&&existing.length>=1&&existing.length<=2&&new Set(existing).size===existing.length&&existing.length===suggested.length&&existing.every(d=>suggested.includes(d));
 return {hold:held||!agrees,status:held?"existing_review":agrees?"agree":result.state==="ready"?"disagreement":"candidate_review",suggested,reason:result.reason};
}
export function v6Health(){
 const cases:{text:string;existing:DepartmentId[];held:boolean;hold:boolean}[]=[
 {text:"Gas band hai.",existing:["ssgc"],held:false,hold:false},
 {text:"Gas band hai.",existing:["kwsc"],held:false,hold:true},
 {text:"Gas band hai.",existing:["ssgc"],held:true,hold:true},
 {text:"Gas band hai aur pani nahi aa raha.",existing:["ssgc","kwsc"],held:false,hold:false},
 {text:"Gas band hai aur pani nahi aa raha.",existing:["ssgc"],held:false,hold:true},
 {text:"Gas band hai aur pani nahi aa raha.",existing:["ssgc","kwsc","kelectric"],held:false,hold:true},
 {text:"",existing:["ssgc"],held:false,hold:true},
 ];
 const matched=cases.filter(x=>applyV6Gate(x.text,x.existing,x.held).hold===x.hold).length;
 return {ok:matched===cases.length,matched,cases:cases.length,source:V6_SOURCE,mode:V6_POLICY};
}
