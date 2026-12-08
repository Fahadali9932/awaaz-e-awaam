/** Scoped role parsing and evidence arbitration. V4 remains shadow-only. */
import {normalizeV4,ontologyEvidence} from "./ontology_v4.ts";
import {analyzeAssertions} from "./assertions.ts";
import {classifyPrototype,type Model} from "./prototypes.ts";
import {classifyV11,type DepartmentId,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import {type Result,type Thresholds} from "./decision_v3.ts";
export type Role="active"|"denied"|"resolved"|"consequence"|"context"|"uncertain";
export type UnitEvidence={start:number;end:number;role:Role;departments:DepartmentId[];rule:string};
export type V4Result=Result&{units:UnitEvidence[]};
const order=(ds:Iterable<DepartmentId>)=>[...new Set(ds)].sort();
const equal=(a:DepartmentId[],b:DepartmentId[])=>JSON.stringify(order(a))===JSON.stringify(order(b));
const independent=/\b(?:aur\s+alag\s+(?:masla\s+yeh?\s+(?:hai|hy|h)|se)|alag\s+se|is\s*ke\s+ilawa|(?:ek|aik)\s+aur\s+alag\s+(?:masla|problem)|doosr[ai]\s+(?:taraf|masla|issue)|dus[r]?i\s+taraf|a\s+separate\s+issue\s+is|another\s+(?:issue|problem)(?:\s+is)?|independently|separately|in\s+addition|plus)\b|(?:اور\s+الگ\s+مسئلہ\s+یہ\s+ہے|اس\s+کے\s+علاوہ|دوسرا\s+مسئلہ|ایک\s+اور\s+مسئلہ|الگ\s+سے)/giu;
const denyPrefix=/\b(?:ye\s+baat\s+ghalat\s+hai\s+ke|ab\s+ye\s+masla\s+nahi\s+hai\s+ke|it\s+is\s+not\s+true\s+that|there\s+is\s+no\s+current\s+issue\s+that)\b/iu;
const pastPrefix=/\b(?:pehle\s+ye\s+masla\s+tha\s+ke|purani\s+complaint\s+thi\s+ke|earlier\s+issue\s+was\s+that|previously\s+we\s+reported\s+that)\b/iu;
const closed=/\b(?:magar\s+wo[h]?\s+ab\s+theek\s+ho\s+chuk[ai]\s+hai|but\s+that\s+issue\s+has\s+now\s+been\s+fixed|ab\s+theek\s+ho\s+(?:gaya|gayi|chuka|chuki)\s+hai|(?:repair|marammat|theek|hal|solve|durust)\s+ho\s+(?:gaya|gayi|chuka|chuki)\s+hai)\b/iu;
const uncertain=/\b(?:shayad|maybe|perhaps|ya\s+nahi|pata\s+nahi\s+(?:ab|kya|kis\s+ka|kis\s+cheez)|not\s+sure\s+(?:what|whether)|cannot\s+(?:tell|describe)|no\s+idea\s+what|baad\s+mein\s+bata\w*|yaqeen\s+nahi|confirm\s+nahi)\b/iu;
const uncertainReport=/\b(?:officer|staff|team|worker|ne)\s+(?:ne\s+)?(?:kaha|keh\s+raha|claimed|reported)\b/iu;
const independentIncomplete=/\b(?:another\s+(?:issue|problem)|(?:aik|ek)\s+aur\s+masla|doosra\s+masla|something\s+else)\b[^.!?;]{0,90}\b(?:wrong|baad\s+mein|pata\s+nahi)\b/iu;
const causal=/\b(?:is\s+wajah\s+se|is\s+se|jis\s+ki\s+wajah\s+se|us\s+ki\s+wajah\s+se|as\s+a\s+result|consequently|therefore|ki\s+wajah\s+se|ke\s+sabab|is\s+sabab\s+se)\b/iu;
const privateDispute=/\b(?:landlord|kiray[ae]dar|tenant|private\s+(?:jhagra|dispute)|personal\s+(?:jhagra|dispute)|wifi|wi-fi|internet\s+provider)\b/iu;
type Span={start:number;end:number;group:number;text:string};
export function sourceSpans(raw:string):{spans:Span[];groups:number;dangling:boolean}{
 const spans:Span[]=[];let group=0,from=0,dangling=false;
 const add=(a:number,b:number)=>{
  let start=a;
  for(const m of raw.slice(a,b).matchAll(/[.!?;۔\n]+/gu)){
   const end=a+m.index!;if(raw.slice(start,end).trim())spans.push({start,end,group,text:raw.slice(start,end)});
   start=end+m[0].length;
  }
  if(raw.slice(start,b).trim())spans.push({start,end:b,group,text:raw.slice(start,b)});
 };
 for(const m of raw.matchAll(independent)){
  add(from,m.index!);
  if(!raw.slice(from,m.index!).trim())dangling=true;
  group++;from=m.index!+m[0].length;
 }
 add(from,raw.length);
 if(!raw.slice(from).replace(/[.!?;۔\s]/gu,""))dangling=true;
 return {spans,groups:group+1,dangling};
}
export function decideV4(input:string,artifact:V11ModelArtifact,model:Model,thresholds:Thresholds):V4Result{
 const units:UnitEvidence[]=[];
 const review=(reason:string):V4Result=>({state:"review",departments:[],reason,confidence:"uncertain",units});
 if(typeof input!=="string"||!input.trim()||input.length>8192||input.trim().split(/\s+/u).length>200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(input))return {...review("INPUT_LIMIT"),state:"invalid"};
 try{
 const raw=input.trim(),text=normalizeV4(raw);
 if(privateDispute.test(text)||independentIncomplete.test(text))return review("UNRESOLVED_CONTEXT");
 const parsed=sourceSpans(raw);
 if(parsed.dangling||parsed.groups>12||parsed.spans.length>24)return review("INCOMPLETE_OR_OVER_LIMIT");
 const active=new Set<DepartmentId>(),groups=new Set<number>();
 let corroborated=true,unresolved=false;
 const push=(p:Span,role:Role,departments:DepartmentId[],rule:string)=>units.push({start:p.start,end:p.end,role,departments:order(departments),rule});
 for(const p of parsed.spans){
  let s=normalizeV4(p.text);
  const full=ontologyEvidence(s);
  const mentioned=order(full.map(x=>x.department));
  if(uncertain.test(s)){push(p,"uncertain",mentioned,"UNCONFIRMED_SUBJECT");unresolved=true;continue;}
  if(denyPrefix.test(s)){push(p,"denied",mentioned,"EXPLICIT_DENIAL");groups.add(p.group);continue;}
  if(pastPrefix.test(s)||closed.test(s)){
   const completion=closed.exec(s);
   const continuation=completion?s.slice(completion.index+completion[0].length):s;
   if(completion&&!uncertainReport.test(s)&&!/\b(?:still|abhi\s+bhi|phir\s+se|dobara|dubara)\b/iu.test(continuation)){
    // Completion is scoped to a single named subject. Multiple owners in
    // the same statement are not automatically all resolved.
    if(mentioned.length<=1){push(p,"resolved",mentioned,"EXPLICIT_COMPLETION");groups.add(p.group);continue;}
   }
   push(p,"uncertain",mentioned,"UNRESOLVED_HISTORY");unresolved=true;continue;
  }
  const cm=causal.exec(s);
  if(cm){
   const root=s.slice(0,cm.index).trim();
   if(!ontologyEvidence(root).some(x=>x.fault&&!x.context)){
    push(p,"uncertain",mentioned,"UNBOUND_CAUSE");unresolved=true;continue;
   }
   // Forward consequence stays attached to the root. Explicit independent
   // connectors have already been split; conflicting asserted root evidence
   // is handled by the arbitration below.
   s=root;
  }
  const matches=ontologyEvidence(s);
  const a=analyzeAssertions(s);
  if(a.uncertain&&matches.some(x=>x.fault)){push(p,"uncertain",mentioned,"AMBIGUOUS_ASSERTION");unresolved=true;continue;}
  const suppressed=new Set(a.assertions.filter(x=>x.status==="negated"||x.status==="resolved"||x.status==="consequence").map(x=>x.department));
  const available=order(matches.filter(x=>x.fault&&!x.context&&(!suppressed.has(x.department)||a.active.includes(x.department))).map(x=>x.department));
  if(!available.length){
   if(matches.some(x=>x.fault)&&!a.assertions.some(x=>x.status==="negated"||x.status==="resolved"||x.status==="consequence")){push(p,"uncertain",mentioned,"UNBOUND_FAULT");unresolved=true;}
   else {push(p,"context",mentioned,"NO_CURRENT_FAULT");if(a.assertions.some(x=>x.status==="negated"||x.status==="resolved"))groups.add(p.group);}
   continue;
  }
  const ranked=classifyPrototype(s,model),positive=order(a.active.filter(d=>available.includes(d)));
  let stat:DepartmentId[]=[];
  try{stat=order(classifyV11(s,artifact).departments);}catch{return review("STATISTICAL_FAILURE");}
  let ds:DepartmentId[]=[];
  if(available.length===1)ds=available;
  else if(equal(positive,available))ds=positive;
  else if(positive.length&&available.every(d=>positive.includes(d)||a.assertions.some(x=>x.department===d&&x.status==="context")))ds=positive;
  else {
   // Prefer an exact independently grounded statistical set; never silently
   // select a subset of multiple compatible fault assertions.
   const supported=available.filter(d=>stat.includes(d)&&ranked.some(x=>x.dept===d&&x.score>=thresholds.score));
   if(equal(supported,available))ds=supported;
   else {push(p,"uncertain",available,"OWNER_CONFLICT");unresolved=true;continue;}
  }
  if(ds.length>2)return review("DEPARTMENT_CAP");
  for(const d of ds){
   active.add(d);
   if(!stat.includes(d)||!ranked.some(x=>x.dept===d&&x.score>=thresholds.score))corroborated=false;
  }
  push(p,"active",ds,cm?"CAUSE_ROOT":"OWNED_FAULT");
  groups.add(p.group);
 }
 if(unresolved)return review("UNRESOLVED_ASSERTION");
 if(parsed.groups>1&&groups.size!==parsed.groups)return review("UNACCOUNTED_INDEPENDENT_UNIT");
 const ds=order(active);
 if(ds.length>2)return review("DEPARTMENT_CAP");
 if(!ds.length)return review("NO_ACTIVE_ISSUE");
 return {state:"ready",departments:ds,reason:"SCOPED_ONTOLOGY",confidence:corroborated?"corroborated":"rule_only",units};
 }catch{return review("INFERENCE_FAILURE");}
}
