/** Scoped asset/fault binding and discourse graph. No external runtime model. */
import {normalizeV6 as normalizeBaseline} from "./concepts.ts";
export function normalizeV6(input:string):string{
 // Canonicalize Roman Urdu variants without treating every occurrence of "ni" as a fault.
 const prepared=input.normalize("NFKC")
 .replace(/\b(?:panni|paanni|paani|pni)\b/giu,"pani")
 .replace(/\b(?:kuky|kyuky|kyunke|kyunkey|kiyunke|qk|kyonki|kyu\s*ke)\b/giu,"kyun ke")
 .replace(/\b(?:ni|nai|nehin|nahin|nhn|nhi)\b/giu,"nahi")
 .replace(/\b(?:aa|a)\s*(rhi|rha|rhe|rahi|raha|rahe)\b/giu,(_,v:string)=>"aa "+({rhi:"rahi",rha:"raha",rhe:"rahe"}[v.toLowerCase()]??v.toLowerCase()))
 .replace(/\b(?:pani|bijli|gas|light)\s+na\s+hone\b/giu,m=>m.replace(/\bna\s+hone\b/iu,"nahi aa rahi"));
 return normalizeBaseline(prepared);
}
type Dept="kelectric"|"kmc"|"kwsc"|"sbca"|"ssgc"|"sswmb";
type Domain={d:Dept;assets:RegExp;faults:RegExp};
const common="damaged|broken|defective|fault|faulty|missing|falling|crack|unsafe|dangerous|danger|removed|cut|loose|repair\\s+needed";
const f=(x:string)=>new RegExp("\\b(?:"+common+"|"+x+")\\b","giu");
const domains:Domain[]=[
 {d:"kelectric",assets:/\b(?:electric(?:ity|al)?(?:\s+utility)?|utility\s+(?:wires?|poles?|conductors?)|power|transformer|voltage|feeder|phase|fuse|breaker|insulator|cables?|wires?|light|pole|electric\s+current|distribution\s+(?:box|cabinet)|substation|load\s*shedding)\b/giu,faults:f("burned|blast|sparks?|smoke|hanging|stopped|low|high|trip\\w*|supply\\s+absent|not\\s+working|incorrect(?:ly)?|leak|exposed|down|insulation\s+removed|strained")},
 {d:"kmc",assets:/\b(?:road|footpath|foot\s+path|pavement|potholes?|street\s+lamp|traffic\s+signal|bridge|underpass|park|stormwater\s+drain|drain|median|divider|kerb|bollards?|playground|public\s+walkway|asphalt|(?:pedestrian|municipal|public)\s+(?:crossing|island|refuge|ramp))\b/giu,faults:f("potholes?|blocked|stopped|sunken|scattered|dislodged|obstruct\\w*|encroach\\w*|qabza|unauthorized|not\\s+working|dark|accumulated")},
 {d:"kwsc",assets:/\b(?:water(?:\s+utility)?|sewer|manhole|tap|hydrant|water\s+main|water\s+tank|reservoir|sewerage\s+pumping\s+station|sewer\s+pump|water\s+valve)\b/giu,faults:f("leak|burst|overflow|blocked|blockage|stopped|low|dirty|supply\\s+absent|backflow|backing\\s+up|not\\s+working|sediment|ret|mitti|smell|wapis|wapas|flowing\\s+back|not\\s+arrived")},
 {d:"ssgc",assets:/\b(?:gas(?:\s+utility)?|gas\s+burner|regulator|flame)\b/giu,faults:f("leak|burst|smell|hiss\\w*|stopped|low|extinguished|supply\\s+absent|not\\s+working|incorrect(?:ly)?|blocked|corrosion|escaping|not\\s+arrived")},
 {d:"sswmb",assets:/\b(?:garbage|municipal\s+bin|waste(?:\s+utility)?|sweeping|waste\\s+container|dumpster|dust\\s*bin|refuse\\s+truck|dead\\s+animal|carcass|janwar|furniture|collection\s+(?:crew|truck|service|vehicle))\b/giu,faults:f("accumulated|overflow|smell|rotting|burned|smoke|not\\s+collected|not\\s+arrived|not\\s+working|left|full|dumped|phenk\\w*|pari|para|pada|not\\s+doing|stopped")},
 {d:"sbca",assets:/\b(?:building(?:\s+authority)?|construction|builder|emergency\s+exit|foundation|balcony|structural\s+(?:column|beam|slab)|excavation|basement|floor|plaza|residential\\s+plot|roof|slab|reinforcement|approved\\s+plans)\b/giu,faults:f("unauthorized|illegal|sunken|hanging|cut|non\\s+safe|no\\s+approval|resumed|violation|qabza|approved\\s+plans\\s+nahi|no\\s+approved\\s+plans|not\\s+approved|pass\\s+nahi|unapproved")},
];
const order=(v:Iterable<Dept>)=>[...new Set(v)].sort();
const statusUncertain=/\b(?:uncertain|unconfirmed|not\s+seen\s+it\s+myself|only\s+heard\s+that|shayad|maybe|perhaps|pata\s+nahi\s+(?:ab|sach|waqai|kya|kis\s+ka|kis\s+cheez)|maloom\s+nahi|yaqeen\s+nahi|confirm\s+nahi|cannot\s+confirm|cannot\s+tell|cannot\s+describe|do\s+not\s+know\s+whether|not\s+sure\s+(?:whether|what)|only\s+(?:a\s+)?rumou?r|ya\s+sirf\s+afwah|ya\s+nahi|baad\s+mein\s+bata\w*|tafseel\s+maloom\s+nahi)\b/iu;
const denialPrefix=/\b(?:it\s+is\s+(?:not\s+true|false)\s+that|main\s+yeh?\s+nahi\s+keh\s+raha\s+ke|yeh?\s+baat\s+incorrect\s+hai\s+ke|is\s+shikayat\s+ki\s+tasdeeq\s+nahi|there\s+is\s+no\s+current\s+(?:issue|fault)|i\s+am\s+not\s+reporting|not\s+the\s+complaint)\b/iu;
const denialSuffix=/\b(?:claim\s+is\s+false|claim\s+was\s+false|claim\s+is\s+incorrect|yeh?\s+baat\s+(?:bilkul\s+)?incorrect\s+hai|yeh?\s+incorrect\s+khabar\s+hai|that\s+claim\s+is\s+false|that\s+is\s+not\s+the\s+complaint|there\s+is\s+no\s+such\s+fault|no\s+issue|no\s+(?:gas|water|electricity|road|building)\s+(?:(?:supply|service)\s+)?(?:fault|issue|problem)|(?:masla|shikayat|kharabi|fault|issue|problem)\s+nahi|(?:is|are|bilkul)\s+normal|normal\s+(?:is|are|hai|hain|chal\s+rahi|chal\s+raha)|no\s+fault|(?:not|nahi)\s+(?:leak|damaged|broken|unsafe|overflow)|(?:leak|damaged|broken|overflow|fault)\s+nahi)\b/iu;
const complete=/\b(?:repair\s+completed|now\s+normal|repair\s+is\s+complete|it\s+has\s+been\s+resolved|issue\s+is\s+no\s+longer\s+present|problem\s+is\s+gone|(?:all|everything)\s+is\s+normal|ab\s+(?:sab\s+)?normal|normal\s+ho\s+chuk\w*|(?:kaam|repair)\s+mukammal|(?:team|staff)\s+(?:sara\s+)?garbage\s+utha\s+kar\s+le\s+gay[ae])\b/iu;
const past=/\b(?:previously|purana|purani|pehle|pehlay|kal\s+tak|old\s+report|earlier\s+complaint|used\s+to)\b/iu;
const ongoing=/\b(?:still|abhi\s+bhi|again|dobara|phir\s+se|not\s+yet|nahi\s+hua|nahi\s+hui|not\s+completed|not\s+resolved)\b/iu;
const irrelevant=/\b(?:television\s+cable|cable\s+subscription|cable\s+tv|private\s+internet|landlord|rent\s+dispute|personal\s+dispute|private\s+dispute|private\s+jhagra|internet\s+provider|internet\s+company|wifi|wi-fi|router)\b/iu;
const explicitNew=/\b(?:separately|actual\s+(?:complaint|fault|issue)|asal\s+(?:shikayat|masla)|ab\s+|now\s+|another\s+|unrelated)\b/iu;
const faultAny=/\b(?:defective|fault|damaged|broken|missing|burst|leak|blocked|stopped|unauthorized|illegal|falling|crack|dangerous|burned|sparks?|smoke|dirty|overflow|accumulated|supply\s+absent|not\s+working|not\s+collected|not\s+arrived|incorrect|sunken|hanging|smell|low|high|cut|rotting|dumped)\b/iu;
type Hit={d:Dept;start:number;end:number;word:string};
type Owned={d:Dept;strength:number};
function hits(t:string):Hit[]{
 const all:Hit[]=[];
 for(const d of domains)for(const m of t.matchAll(d.assets)){
  const start=m.index!,end=start+m[0].length,word=m[0];
  // A municipal light is not the electricity utility; a stormwater
  // drain is not sanitary sewerage. Do not classify unqualified pipe.
  if(d.d==="kelectric"&&word==="electricity"&&/\b(?:water\s+pump|pump\s+motor)\b/.test(t.slice(end,end+25)))continue;
  if(d.d==="kwsc"&&word==="water"&&/\bstormwater\s+drain\b/.test(t))continue;
  if(d.d==="sbca"&&["slab","floor","roof"].includes(word)&&/\b(?:road|footpath|bridge|underpass|park)\b/.test(t.slice(Math.max(0,start-25),start)))continue;
  all.push({d:d.d,start,end,word});
 }
 return all.sort((a,b)=>a.start-b.start||b.end-a.end);
}
function contextOnly(t:string,h:Hit,hs:Hit[]){
 const prior=t.slice(Math.max(0,h.start-45),h.start),after=t.slice(h.end,h.end+55);
 const comma=t.search(/[,،]/u);
 if(comma>=0&&h.end<=comma&&/^\s*(?:near|outside|beside)\b/iu.test(t)&&hs.some(x=>x.start>comma&&x.d!==h.d))return true;
 // A named object within an explicit locative phrase is not a second
 // fault merely because the actual subject's predicate follows it.
 if(/\b(?:near|outside|beside)\s+(?:(?:the|public|municipal|local|main|pedestrian)\s+)*$/iu.test(prior)&&h.d==="kmc"&&/\bgarbage\s+carcass\b/iu.test(prior)&&hs.some(x=>x.end<h.start&&x.d==="sswmb"))return true;
 const following=hs.find(x=>x.d!==h.d&&x.start>=h.end);
 const preceding=hs.filter(x=>x.d!==h.d&&x.end<=h.start).at(-1);
 // Treat a locative as context only when it introduces another owned
 // subject, not when it locates a fault belonging to the same asset.
 if(following&&/^\s*(?:of\s+)?(?:the\s+)?(?:meter|pole|wire|tank|container|pipe|line|transformer|building|main|station|road|bridge)?\s*(?:near|ke\s+paas|ke\s+neeche|on|par|ke\s+kinare|in\s+front)\b/iu.test(after))return true;
 if(following&&/\b(?:near|beside|outside)\s+(?:(?:the|public|municipal|local|main)\s+)*$/iu.test(prior)&&following.start-h.end<100)return true;
 if(preceding&&/\b(?:near|beside|outside)\s+(?:(?:the|public|municipal|local|main)\s+)*$/iu.test(prior)&&faultAny.test(t.slice(preceding.end,h.start)))return true;
 return false;
}
export function ownership(text:string):Owned[]{
 const t=text.trim(),hs=hits(t),owned:Owned[]=[];
 for(const d of domains){
  const localHits=hs.filter(h=>h.d===d.d&&!contextOnly(t,h,hs));
  let best=0;
  for(const h of localHits){
   const prev=hs.filter(x=>x.d!==h.d&&x.end<=h.start&&!contextOnly(t,x,hs)).at(-1);
   const next=hs.find(x=>x.d!==h.d&&x.start>=h.end&&!contextOnly(t,x,hs));
   const start=Math.max(0,prev?.end??0,h.start-(d.d==="sbca"&&/\bunauthorized\s+extension\b/iu.test(t)?75:35)),end=Math.min(t.length,next?.start??t.length,h.end+130);
   const span=t.slice(start,end);
   if(d.d==="sbca"&&/\bresumed\b/iu.test(span)&&!/\b(?:sealed|unauthorized|illegal|stop\s+work)\b/iu.test(t))continue;
   const fs=[...span.matchAll(d.faults)];
   if(!fs.length)continue;
   const nearest=Math.min(...fs.map(m=>Math.min(Math.abs(start+m.index!-h.end),Math.abs(start+m.index!+m[0].length-h.start))));
   best=Math.max(best,nearest<=45?3:nearest<=90?2:1);
  }
  if(best)owned.push({d:d.d,strength:best});
 }
 return owned;
}
export type Scope={text:string;role:"active"|"denied"|"resolved"|"context"|"consequence"|"uncertain";owners:Dept[]};
export type GraphResult={state:"ready"|"review"|"invalid";departments:Dept[];reason:string;scopes:Omit<Scope,"text">[]};
const brief=(s:Scope[])=>s.map(({role,owners})=>({role,owners}));
/**
 * Resolve a restricted unpunctuated, postposed cause chain:
 * A fault because B fault [effect of A] A fault consequently.
 * A and B must be distinct, the repeated A must be the identical
 * normalized outage, and all remaining civic mentions must be explicitly
 * domestic consequences. No independent public service or denial is dropped.
 */
function postposedOutageChain(t:string):Scope[]|null{
 if((t.match(/\bbecause\b/giu)??[]).length!==1||(t.match(/\bconsequently\b/giu)??[]).length!==1||
   /\b(?:separately|and|but|plus|another|independent|unrelated|also|bhi|dono|still|again|municipal|public|collection|not collected|uncertain|normal|repair completed)\b/iu.test(t)||
   denialPrefix.test(t)||denialSuffix.test(t)||complete.test(t)||statusUncertain.test(t))return null;
 const atom="(?:electricity|light|power|gas|water)\\s+supply\\s+absent";
 const m=new RegExp("^(.*?)\\b("+atom+")\\s+because\\s+(.*?)\\b("+atom+")\\s+(.+?)\\s+("+atom+")\\s+consequently[.!?;]*$","iu").exec(t);
 if(!m)return null;
 const [_,prefix,dependent,beforeRoot,root,effect,repeated]=m;
 const a=ownership(dependent),b=ownership(root),r=ownership(repeated);
 if(a.length!==1||b.length!==1||r.length!==1||a[0].d===b[0].d||a[0].d!==r[0].d)return null;
 if(ownership(prefix).length||hits(beforeRoot).length||/\b(?:fault|damaged|broken|leak|blocked|stopped|illegal|unauthorized|burst|sparks?|smoke|overflow|not working|supply absent)\b/iu.test(effect))return null;
 // A private household outcome must be overtly identified; a bare garbage
 // mention or public collection failure is not sufficient.
 const h=order(hits(effect).map(x=>x.d));
 if(!h.length||h.some(d=>d!=="sswmb")||!/(?:\b(?:ghar|home|house|flat|domestic|household)\b)/iu.test(effect)||!/\b(?:garbage)\b/iu.test(effect))return null;
 return [{text:root,role:"active",owners:[b[0].d]},
 {text:dependent,role:"consequence",owners:[a[0].d]},
 {text:effect,role:"consequence",owners:h}];
}
export function parseScopes(input:string):{scopes:Scope[];reviewReason:string|null}{
 const t=normalizeV6(input);
 const scopes:Scope[]=[];
 const review=(reason:string)=>({scopes,reviewReason:reason});
 if(irrelevant.test(t))return review("OUT_OF_SCOPE");
 if(statusUncertain.test(t))return review("UNCONFIRMED");
 const chain=postposedOutageChain(t);if(chain)return {scopes:chain,reviewReason:null};
 // Do not silently drop explicit unaccounted independent groups.
 // A mid-clause independence adverb can modify an already named
 // subject ("building separately damaged"); don't split off its predicate.
 const repaired=t.replace(/([^.!?;۔؛\n]+?)\bseparately\b([^.!?;۔؛\n]+)/giu,(whole,left:string,right:string)=>{
   if(hits(left).length&&!hits(right).length&&faultAny.test(right)&&!faultAny.test(left))return left+" "+right;
   return whole;
 });
 const groups=repaired.split(/\bseparately\b/iu);
 if(groups.length>12||groups.some((g,i)=>i!==0&&!g.replace(/[\s.!?;۔،,:]/gu,"")))return review("DANGLING_INDEPENDENT");
 for(const [groupIndex,g] of groups.entries()){
  const parts=g.split(/[.!?;۔؛\n]+|\bbut\s+(?=complaint\s+actually|actual\s+complaint|meri\s+asal\s+shikayat)/iu).map(s=>s.trim()).filter(Boolean);
  if(parts.length>24)return review("CLAUSE_LIMIT");
  let groupAccounted=false; const groupStart=scopes.length;
  for(let i=0;i<parts.length;i++){
   let s=parts[i];
   const currentHits=hits(s);
   const next=parts[i+1]??"";
   const nextHits=hits(next);
   const currentOwners=order(ownership(s).map(x=>x.d));
   const nextOwners=order(nextHits.map(x=>x.d));
   // Keep an explicit correction or closure with its immediately preceding
   // subject only if the following sentence does not report a new asset.
   if(currentHits.length&&next&&!denialPrefix.test(next)&&currentOwners.length===1&&(!nextHits.length||nextOwners.length===1&&nextOwners[0]===currentOwners[0])&&(!explicitNew.test(next)||!nextHits.length&&complete.test(next))&& (denialSuffix.test(next)||complete.test(next))){
    s+=" "+next;i++;
   }
   // When one sentence contains a contrast followed by a genuinely new
   // subject, split before resolving status. No blanket suppression.
   const cut=s.search(/\b(?:but|now|ab)\s+(?:(?:the\s+)?actual\s+(?:complaint|fault|issue)|(?:meri\s+)?asal\s+(?:shikayat|masla)|(?:the\s+)?new\s+(?:fault|issue)|(?:the\s+)?(?:gas|water|electricity|road|garbage|building|sewer|feeder|transformer))\b/iu);
   if(cut>0&&hits(s.slice(cut)).length&&hits(s.slice(0,cut)).length){
    const tail=s.slice(cut).replace(/^\s*(?:but|now|ab)\s+/iu,"");
    const prior=s.slice(0,cut);
    if(denialPrefix.test(prior)||denialSuffix.test(prior)||complete.test(prior)||past.test(prior)){
     s=prior;parts.splice(i+1,0,tail);
    }
   }
   // A denial before a comma may be followed by a new, independent
   // subject or an explicit request. Resolve that subject separately.
   if(denialPrefix.test(s)||denialSuffix.test(s)){
    const comma=s.indexOf(",");
    if(comma>0){const a=s.slice(0,comma),b=s.slice(comma+1);
     if((denialPrefix.test(a)||denialSuffix.test(a))&&hits(a).length&&hits(b).length&&hits(b).some(x=>!hits(a).some(y=>y.d===x.d))){s=a;parts.splice(i+1,0,b);}
    }
   }
   // Explicit causal conjunction "so" only when two domain-bearing
   // clauses and a grounded root coexist; avoid narrative "so".
   const so=/,\s*so\s+/iu.exec(s);
   if(so&&ownership(s.slice(0,so.index)).length===1&&hits(s.slice(so.index+so[0].length)).length){
    s=s.slice(0,so.index)+" consequently "+s.slice(so.index+so[0].length);
   }
   const comma2=s.indexOf(",");
   if(comma2>0){
    const a=s.slice(0,comma2),b=s.slice(comma2+1);
    const ao=ownership(a),bo=ownership(b),ah=hits(a),bh=hits(b);
    const separateFaults=ao.length===1&&bo.length===1&&ao[0].d!==bo[0].d&&!/\b(?:because|consequently)\b/iu.test(b);
    const separateDenial=(denialPrefix.test(a)||denialSuffix.test(a))&&bo.length===1&&ah.some(x=>x.d!==bo[0].d)
      ||(denialPrefix.test(b)||denialSuffix.test(b))&&ao.length===1&&bh.some(x=>x.d!==ao[0].d);
    if(separateFaults||separateDenial){s=a;parts.splice(i+1,0,b);}
   }
   // A sentence-level consequence inherits only the immediately preceding
   // unique active event in the same discourse group.
   if(/^\s*consequently\b/iu.test(s)){
    const prev=scopes.at(-1);
    if(!groupAccounted||prev?.role!=="active"||prev.owners.length!==1)return review("UNBOUND_CAUSE");
    scopes.push({text:s,role:"consequence",owners:order(hits(s).map(x=>x.d))});continue;
   }
   // A denial inside a consequence does not negate its independently
   // asserted root. Preserve the root only when its own polarity is clear.
   const forward=/\bconsequently\b/iu.exec(s);
   if(forward&&denialSuffix.test(s)&&!denialPrefix.test(s)){
    const root=s.slice(0,forward.index),effect=s.slice(forward.index+forward[0].length);
    const ro=ownership(root);
    if(ro.length===1&&!denialSuffix.test(root)&&!complete.test(root)&&denialSuffix.test(effect)){
     scopes.push({text:root,role:"active",owners:[ro[0].d]},{text:effect,role:"consequence",owners:order(hits(effect).map(x=>x.d))});groupAccounted=true;continue;
    }
   }
   // Split a contrast when a separate owner is explicitly normal/denied,
   // even if the first clause was an affirmative current fault.
   const contrast=/\bbut\b/iu.exec(s);
   if(contrast){
    const left=s.slice(0,contrast.index),right=s.slice(contrast.index+contrast[0].length);
    const lo=ownership(left),rh=hits(right);
    if(lo.length===1&&rh.length&&rh.every(x=>x.d!==lo[0].d)&&
      (denialSuffix.test(right)||denialPrefix.test(right)||complete.test(right))){
      s=left;parts.splice(i+1,0,right);
    }
   }
   const h=hits(s),mentioned=order(h.map(x=>x.d));
   if(!mentioned.length){
    if(/\b(?:another\s+(?:issue|problem)|alag\s+masla|fault\s+hai|kharabi\s+hai)\b/iu.test(s))return review("UNACCOUNTED_FAULT");
    scopes.push({text:s,role:"context",owners:[]});continue;
   }
   const completion=complete.exec(s);
   if(completion&&!ongoing.test(s.slice(completion.index+completion[0].length))&&!/\b(?:not|nahi)\s+(?:repair\s+completed|now\s+normal)\b/iu.test(s)){
    if(mentioned.length>1&&ownership(s).length>1)return review("COMPLETION_SCOPE");
    scopes.push({text:s,role:"resolved",owners:mentioned});groupAccounted=true;continue;
   }
   if(denialPrefix.test(s)||denialSuffix.test(s)){
    // A single denial may suppress only the subject it refers to.
    if(mentioned.length>1&&ownership(s).length>1)return review("DENIAL_SCOPE");
    scopes.push({text:s,role:"denied",owners:mentioned});groupAccounted=true;continue;
   }
   if(past.test(s)&&/\b(?:tha|thi|was|were|used\s+to)\b/iu.test(s)&&!ongoing.test(s)&&!/\b(?:repair\s+chahiye|still\s+needs|needs\s+repair)\b/iu.test(s)&&!/\b(?:dono\s+ki\s+shikayat|both\s+(?:issues|need\s+repair)|do\s+different\s+complaints)\b/iu.test(t))return review("UNRESOLVED_HISTORY");
   // Reverse and forward causal statements are distinct. Keep the asserted
   // root only. A root without owned fault evidence is not presumed valid.
   // Causative predicates can encode the same directed relation without
   // an explicit connective: a feeder fault has stopped the water pump.
   const implicit=/\b(?:has|have|had)\s+(?:stopped|blocked|disabled|interrupted)\s+(?=(?:the\s+)?(?:water\s+pump|gas\s+supply|electricity\s+supply|waste\s+collection|traffic)\b)/iu.exec(s);
   if(implicit&&!/\b(?:because|consequently)\b/iu.test(s)){
    const root=s.slice(0,implicit.index),effect=s.slice(implicit.index);
    const ro=ownership(root);
    if(ro.length===1&&hits(effect).some(x=>x.d!==ro[0].d)){
     scopes.push({text:root,role:"active",owners:[ro[0].d]},{text:effect,role:"consequence",owners:order(hits(effect).map(x=>x.d))});groupAccounted=true;continue;
    }
   }
   let cause=/\b(because|consequently)\b/iu.exec(s);
   // "X therefore is not working because Y failed" is a reverse
   // causal construction; do not mistake the discourse adverb for a root.
   if(cause?.[1].toLowerCase()==="consequently"&&!ownership(s.slice(0,cause.index)).length){const reverse=/\bbecause\b/iu.exec(s);if(reverse&&reverse.index>cause.index)cause=reverse as RegExpExecArray;}
   if(cause&&cause[0].toLowerCase()==="because"&&cause[1]===undefined)cause[1]="because";
   if(cause){
    const left=s.slice(0,cause.index).trim(),right=s.slice(cause.index+cause[0].length).trim();
    const root=cause[1].toLowerCase()==="because"?right:left;
    const dependent=cause[1].toLowerCase()==="because"?left:right;
    if(!root||!dependent)return review("UNBOUND_CAUSE");
    let owners=ownership(root);
    // A same-service supply explanation does not introduce a new agency.
    // It is safe only when a single gas asset has a grounded current fault
    // and the causal complement explicitly says supply, not another asset.
    if(!owners.length&&cause[1].toLowerCase()==="because"&&/^supply(?:\s|$)/iu.test(root)){
     const local=ownership(dependent);
     if(local.length===1&&local[0].d==="ssgc"){scopes.push({text:dependent,role:"active",owners:["ssgc"]});groupAccounted=true;continue;}
    }
    // Resolve a demonstrative reference to the immediately preceding, 
    // uniquely grounded active event, not to an arbitrary earlier mention.
    if(!owners.length&&cause[1].toLowerCase()==="consequently"&&/^\s*(?:isi|is|this|that|the\s+same|اسی|اس)\s+(?:leak|fault|damage|issue|problem|construction|garbage|waste|outage)\s*,?\s*$/iu.test(root)){
     const prev=scopes.at(-1);
     if(prev?.role==="active"&&prev.owners.length===1)owners=[{d:prev.owners[0],strength:3}];
    }
    if(owners.length!==1)return review("AMBIGUOUS_CAUSE");
    // A consecutive causal chain may reuse the previously established dependent
    // service as its intermediate root, but never infer a new independent fault.
    const prior=scopes.slice(groupStart),previous=prior.at(-1);
    const inherited=previous?.role==="consequence"&&previous.owners.length===1&&previous.owners[0]===owners[0].d
      &&prior.filter(x=>x.role==="active").flatMap(x=>x.owners).filter((x,i,a)=>a.indexOf(x)===i).length===1
      &&!explicitNew.test(root)&&!ongoing.test(root)&&!denialPrefix.test(root)&&!denialSuffix.test(root)&&!complete.test(root);
    scopes.push({text:root,role:inherited?"consequence":"active",owners:[owners[0].d]});
    scopes.push({text:dependent,role:"consequence",owners:order(hits(dependent).map(x=>x.d))});
    groupAccounted=true;continue;
   }
   // Split conjunctions only when both sides express separately owned
   // predicates. A shared service-outage predicate ("gas and water stopped")
   // is handled as an explicit shared assertion.
   // Shared explicit outage of two coordinated utility subjects must be
   // handled before nearest-predicate ownership can drop the first subject.
   const shared=/\b(electricity|gas|water)\s+and\s+(electricity|gas|water)\s+(?:(?:ki|ka|of)\s+)?(?:supply\s+)?(?:are\s+)?(?:both|dono)\s+(?:(?:ki|ka|of)\s+)?(?:supply\s+)?(?:stopped|missing|supply\s+absent|not\s+working)\b/iu.exec(s)??/\b(?:both|dono)\s+(electricity|gas|water)\s+and\s+(electricity|gas|water)\s+(?:suppl(?:y|ies)\s+)?(?:(?:have|has|are|is)\s+)?(?:stopped|missing|supply\s+absent|not\s+working)\b/iu.exec(s);
   if(shared&&mentioned.length===2&&shared[1]!==shared[2]){
    scopes.push({text:s,role:"active",owners:mentioned});groupAccounted=true;continue;
   }
   const candidates=ownership(s);
   if(mentioned.length>1){
    const and=/\b(?:and|plus|saath\s+hi|sath\s+hi)\b/giu;
    let separate=false;
    for(const m of s.matchAll(and)){
     const left=s.slice(0,m.index!),right=s.slice(m.index!+m[0].length);
     const a=ownership(left),b=ownership(right);
     if(a.length===1&&b.length===1&&a[0].d!==b[0].d){
      scopes.push({text:left,role:"active",owners:[a[0].d]},{text:right,role:"active",owners:[b[0].d]});
      separate=true;groupAccounted=true;break;
     }
    }
    if(separate)continue;
    if(/\b(?:both|dono)\b/iu.test(s)&&candidates.length===2){
     scopes.push({text:s,role:"active",owners:order(candidates.map(x=>x.d))});groupAccounted=true;continue;
    }
    if(candidates.length>1){
    const ranked=[...candidates].sort((a,b)=>b.strength-a.strength);
    if(ranked[0].strength>=3&&ranked[1].strength===1&&hits(s).filter(x=>x.d===ranked[1].d).every(x=>contextOnly(s,x,hits(s)))){
     scopes.push({text:s,role:"active",owners:[ranked[0].d]});groupAccounted=true;continue;
    }
    return review("MULTIPLE_UNBOUND_OWNERS");
    }
   }
   if(candidates.length===1){
    // If the same phrase refers to another domain, require that it is
    // clearly a location or has no competing local predicate.
    scopes.push({text:s,role:"active",owners:[candidates[0].d]});groupAccounted=true;continue;
   }
   // A shared predicate may be situated after both explicit service names.
   if(mentioned.length===2&&/\b(?:both|dono)\b/iu.test(s)&&/\b(?:stopped|supply\s+absent|not\s+working)\b/iu.test(s)){
    scopes.push({text:s,role:"active",owners:mentioned});groupAccounted=true;continue;
   }
   if(faultAny.test(s))return review("UNBOUND_ASSET");
   scopes.push({text:s,role:"context",owners:mentioned});
  }
  if(groups.length>1&&!groupAccounted){
   // A preamble before the first explicit independent issue is not itself
   // an issue. Only discard it when it carries no owned asset or predicate.
   const neutralPreamble=groupIndex===0&&scopes.every(x=>x.role==="context"&&x.owners.length===0);
   if(!neutralPreamble)return review("UNACCOUNTED_INDEPENDENT");
  }
 }
 return {scopes,reviewReason:null};
}
export function decideV6(input:string):GraphResult{
 const invalid=typeof input!=="string"||!input.trim()||input.length>8192||input.trim().split(/\s+/u).length>200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(input);
 if(invalid)return {state:"invalid",departments:[],reason:"INPUT_LIMIT",scopes:[]};
 try{
  const p=parseScopes(input),active=order(p.scopes.filter(s=>s.role==="active").flatMap(s=>s.owners));
  if(p.reviewReason||!active.length||active.length>2)return {state:"review",departments:[],reason:p.reviewReason??(!active.length?"NO_ACTIVE_ISSUE":"DEPARTMENT_CAP"),scopes:brief(p.scopes)};
  return {state:"ready",departments:active,reason:postposedOutageChain(normalizeV6(input))?"POSTPOSED_CAUSAL_CHAIN":"SCOPED_ASSET_FAULT_GRAPH",scopes:brief(p.scopes)};
 }catch{return {state:"review",departments:[],reason:"INFERENCE_FAILURE",scopes:[]};}
}
