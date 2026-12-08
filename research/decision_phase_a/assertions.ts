/**
 * Clause assertion layer. Distinguishes a reported asset, its predicate,
 * polarity/aspect, and a context-only reference. No external model or I/O.
 * Offsets refer to the original trimmed complaint (UTF-16).
 */
import {type DepartmentId,normalizeRomanUrduText} from "../../supabase/functions/_shared/v11-engine.ts";
export type Status="active"|"negated"|"resolved"|"context"|"uncertain"|"consequence";
export type Assertion={department:DepartmentId;start:number;end:number;status:Status;rule:string};
export type Analysis={assertions:Assertion[];active:DepartmentId[];uncertain:boolean;reason:string|null;coverage:boolean};
type Domain={id:DepartmentId;asset:RegExp;fault:RegExp;direct:RegExp};
const domains:Domain[]=[
 {id:"kmc",asset:/\b(?:sarak|sadak|road|foot\s*path|pavement|street\s*lights?|batti(?:yan)?|bridge|pul|flyover|underpass|naal[ai]|nala|nullah|stormwater|drainage|tiles)\b/i,
 fault:/\b(?:toot\w*|broken|gaddh\w*|khadd\w*|potholes?|dhans\w*|kharab|damage[d]?|crack\w*|missing|choke|band|andhera|encroach\w*|qabza|nikl\w*)\b/i,
 direct:/\b(?:potholes?|gaddh\w*|khadd\w*)\b/i},
 {id:"kwsc",asset:/\b(?:pani|paani|water|sewer(?:age)?|sewage|gutter|manhole|nal(?:on)?|water\s*main|pipe(?:line)?|tap|tanki|pump|motor)\b/i,
 fault:/\b(?:leak\w*|phat\w*|burst|choke\w*|overflow\w*|ub[ah]l\w*|contaminat\w*|ganda|kala|black|badboo|missing|gha?ib|chori|band|shortage|sookh\w*|pressure\s+(?:\w+\s+){0,2}kam|nahi\s+(?:aa|bhar|mil|chal)|dhakkan\s+(?:lagwa|lagana)|wapis\s+aa)\b/i,
 direct:/\b(?:manhole|gutter|sewer(?:age)?|water\s+(?:main|pipeline|supply))\b[^.!?;]{0,70}\b(?:missing|gha?ib|chori|choke\w*|overflow\w*|leak\w*|burst|phat\w*)\b/i},
 {id:"kelectric",asset:/\b(?:bijli|bijlee|light|current|electric(?:ity)?|power|feeder|transformer|taar|wire|cable|pole|khamb\w*|voltage|k-?electric|load\s*shedding)\b/i,
 fault:/\b(?:band|gayab|outage|cut|trip\w*|down|fault|kharab|kharabi|toot\w*|broken|gir\w*|latak\w*|spark\w*|blast|jal\w*|burn\w*|low|zero|kam|zyada|fluctuat\w*|nahi\s+aa|chali\s+gayi|gayi)\b/i,
 direct:/\b(?:load\s*shedding|power\s+outage|voltage\s+(?:\w+\s+){0,4}(?:kam|low|zero|fluctuat\w*)|feeder\s+(?:\w+\s+){0,3}(?:trip\w*|down|band|fault))\b/i},
 {id:"ssgc",asset:/\b(?:gas|sui\s*gas|chulha|flame|ssgc|regulator|gas\s*meter)\b/i,
 fault:/\b(?:leak\w*|boo|badboo|smell|hiss|band|gayab|low|zero|kam|kamzor|weak|nahi\s+(?:aa|jal|mil)|phat\w*|burst|dhamaka|pressure\s+(?:\w+\s+){0,3}(?:kam|zero|low))\b/i,
 direct:/\b(?:gas\s+(?:leak\w*|band|gayab)|chulha\s+nahi\s+jal\w*|flame\s+(?:\w+\s+){0,2}(?:kamzor|weak|low))\b/i},
 {id:"sswmb",asset:/\b(?:kachr\w*|kura|trash|garbage|dust\s*bin|bins?|waste|dumpster|dump|collection\s+(?:truck|gaari|gari)|sweeper|laash|carcass|dead\s+animal|safai)\b/i,
 fault:/\b(?:dher|jama|par[ai]\b|pari|para|overflow\w*|bhar\w*|sad\s+raha|badboo|taffun|missing|nahi\s+(?:uth\w*|aayi|aai|aa|ho|kar|hui)|na\s+hone|collection\s+(?:nahi|na)|rotti\w*|saaf\s+nahi)\b/i,
 direct:/\b(?:kachr\w*|garbage|waste)\s+(?:\w+\s+){0,4}(?:dher|jama|overflow\w*|nahi\s+(?:uth\w*|aayi|aai|aa|ho|hui))\b/i},
 {id:"sbca",asset:/\b(?:building|imarat|builder|tameer|construction|floor[s]?|manzil\w*|chh?ajja|balcony|deewar|wall|pillar[s]?|foundation|basement|excavation|plot)\b/i,
 fault:/\b(?:illegal|ghair\s*qanooni|gheir\s*qanooni|bina\s+(?:permit|noc|approval|permission)|baghair\s+(?:approval|permission|noc)|extra\s+floor[s]?|crack\w*|dara+r\w*|girne|gir\s*raha|collapse|unsafe|khasta|violation|khatra)\b/i,
 direct:/\b(?:illegal\s+(?:construction|tameer)|ghair\s*qanooni\s+tameer|extra\s+floor[s]?|(?:building|imarat|chh?ajja)\s+(?:\w+\s+){0,4}girne)\b/i},
];
const order=(xs:Iterable<DepartmentId>)=>[...new Set(xs)].sort();
const uncertainPattern=/\b(?:pata\s+nahi|maloom\s+nahi|yaqeen\s+nahi|confirm\s+nahi|shayad|maybe|perhaps|not\s+sure|unsure|samajh\s+nahi\s+(?:aata|aa\s+raha)|ya\s+nahi|baad\s+mein\s+bata\w*|cannot\s+describe|don't\s+know)\b/i;
const dangling=/\b(?:aur\s+(?:aik\s+)?(?:aur|alag\s+se)|alag\s+se|another\s+(?:issue|problem)(?:\s+is)?|in\s+addition|separately|something\s+else|doosr[ai]\s+(?:masla|issue))\W*$/i;
const explicitNeg=/\b(?:koi\s+(?:\w+\s+){0,3}(?:masla|problem|issue|fault|kharabi|gaddh\w*|overflow|leak\w*)\s+nahi|(?:masla|issue|fault|problem|kharab|broken|khula|overflow|leak\w*)\s+nahi|(?:complaint|shikayat)\s+nahi|(?:bilkul\s+)?(?:theek|sahi|safe)\s*(?:hai|hain)?\b|(?:not|no)\s+(?:broken|damaged|fault|issue|problem|leak\w*)|(?:repair|team)\s+mat\s+bhej\w*)\b/i;
const completed=/\b(?:(?:theek|sahi|hal|solve|repair|fix|durust|saaf|marammat)\s+(?:\w+\s+){0,2}ho\s*(?:gay[ai]|chuk[ai])(?:\s+hai)?|(?:repair|marammat)\s+(?:\w+\s+){0,3}mukammal\s+ho\s+gay[ai]|restore\s+kar\s+di\s+gayi|(?:fixed|repaired|resolved|restored)\s*(?:now|already)?|supply\s+wapis\s+aa\s+gayi)\b/i;
const historical=/\b(?:pehle|purana|purani|kal\s+tak|past\s+issue|used\s+to)\b/i;
const continued=/\b(?:abhi\s+bhi|still|dobara|dubara|phir\s+se|baqi\s+hai|pehle\s+se)\b/i;
const request=/\b(?:chahiye|zaroorat|karwa\w*|karwana|lagwa\w*|bhejein|repair\s+chahiye|check\s+karwa\w*)\b/i;
const contextual=/\b(?:ke\s+(?:paas|qareeb|saamne|samne|saath|sath|peechay|peeche)|ke\s+bahar|wali\s+taraf|ke\s+andar\s+se|ko\s+(?:pehle\s+)?(?:bhi\s+)?bataya|near|beside|outside|in\s+front\s+of)\b/i;
const causation=/\b(?:jis\s+(?:ki\s+)?wajah\s+se|us\s+(?:ki\s+)?wajah\s+se|is\s+wajah\s+se|is\s+sabab\s+se|ki\s+wajah\s+se|ke\s+sabab|hone\s+se|phatne\s+se|leak\s+se|kharabi\s+se|band\s+(?:hua|hui)\s+to|kyun\s+ke|because|due\s+to|as\s+a\s+result)\b/i;

type Clause={text:string;start:number;end:number};
export function clauses(text:string):Clause[]{
 const out:Clause[]=[];let from=0;
 const add=(end:number)=>{
  let a=from,b=end;while(a<b&&/\s/u.test(text[a]))a++;while(b>a&&/\s/u.test(text[b-1]))b--;
  if(a<b)out.push({text:text.slice(a,b),start:a,end:b});
 };
 // Keep commas inside assertions; split on them only where an explicit new
 // subject/discourse transition is present. Never split a causal connector.
 const sep=/[.!?;\n]+|\b(?:lekin|magar|however|but|aur\s+alag\s+se|alag\s+se|is\s+ke\s+ilawa|in\s+addition|separately|independently|another\s+(?:issue|problem)(?:\s+is)?|plus|jab\s+ke|dus(?:r[aiy]|re)\s+(?:taraf|jagah|lane)|doosr[aiy]\s+(?:taraf|jagah|lane)|aur(?=\s+(?:gas|bijli|pani|water|kachr\w*|garbage|sarak|road|manhole|gutter|building|imarat|transformer|feeder)\b))\b/giu;
 for(const m of text.matchAll(sep)){
  add(m.index!);from=m.index!+m[0].length;
 }
 add(text.length);return out;
}
type Hit={d:Domain;start:number;end:number;asset:string};
function hits(t:string):Hit[]{
 const arr:Hit[]=[];
 for(const d of domains){
  for(const m of t.matchAll(new RegExp(d.asset.source,"gi"))){
   const start=m.index!,end=start+m[0].length;
   // A generic pipe in a gas conduit is not a water asset. A street light is
   // municipal illumination, not a power-network fault merely by name.
   if(d.id==="kwsc"&&/^(?:pipe|pipeline)$/i.test(m[0])&&/\bgas\s+(?:ki\s+|ka\s+)?(?:main\s+)?$/i.test(t.slice(Math.max(0,start-35),start)))continue;
   if(d.id==="kelectric"&&m[0]==="light"&&/\bstreet\s*$/i.test(t.slice(Math.max(0,start-15),start)))continue;
   arr.push({d,start,end,asset:m[0]});
  }
 }
 return arr.sort((a,b)=>a.start-b.start||b.end-a.end);
}
function assertionsFor(c:Clause):Assertion[]{
 const t=normalizeRomanUrduText(c.text);
 const hs=hits(t),out:Assertion[]=[];
 const add=(department:DepartmentId,status:Status,rule:string)=>{
  if(!out.some(x=>x.department===department&&x.status===status&&x.rule===rule))out.push({department,start:c.start,end:c.end,status,rule});
 };
 const distinct=order(hs.map(h=>h.d.id));
 // A completed event applies only to the named subject; do not infer that an
 // unrelated later defect has also been repaired.
 if(distinct.length===1&&completed.test(t)&&!continued.test(t)&&!uncertainPattern.test(t)&&!/\b(?:kaha|kehta|keh\s+raha|claimed|reported|agar|if)\b/i.test(t)){
  add(distinct[0],"resolved","COMPLETED_ASPECT");return out;
 }
 const causal=causation.exec(t);
 for(const h of hs){
  const before=t.slice(Math.max(0,h.start-45),h.start),after=t.slice(h.end,Math.min(t.length,h.end+65));
  // Limit predicate binding to the nearest different subject, while allowing
  // modifiers of the same asset (e.g. public water pipeline).
  const previous=hs.filter(x=>x.d.id!==h.d.id&&x.end<=h.start).at(-1);
  const following=hs.find(x=>x.d.id!==h.d.id&&x.start>=h.end);
  const start=Math.max(0,h.start-45,previous?.end??0);
  const end=Math.min(t.length,h.end+75,following?.start??t.length);
  const span=t.slice(start,end),tail=t.slice(h.end,end);
  const assetContext=contextual.test(after.slice(0,35))||/\b(?:near|beside|outside)\s*$/i.test(before);
  // "no defect" differs from service deprivation ("no water"). Affirmative
  // service restoration is not inferred from a negative outage predicate.
  const denial=explicitNeg.test(span)||(/^(?:bijli|light|gas|pani)$/i.test(h.asset)&&/^\s+(?:bilkul\s+)?aa\s+rahi\s+hai\b/i.test(tail))||/\bna\s*$/i.test(before)&&/\b(?:masla|issue|fault)\b/i.test(tail);
  if(denial&&!continued.test(span)){
   add(h.d.id,"negated","EXPLICIT_POLARITY");continue;
  }
  if(assetContext&&!h.d.fault.test(tail.split(/\b(?:ke\s+(?:paas|qareeb|saamne|samne|saath|sath|peechay|peeche)|near|beside)\b/i)[0])){
   add(h.d.id,"context","LOCATIVE_OR_RECIPIENT");continue;
  }
  let fault=h.d.fault.test(span)||h.d.direct.test(span);
  // Nearby road/pipe mentions are not electrical/water faults if the only
  // predicate belongs to another explicitly named utility.
  if(h.d.id==="kwsc"&&/^(?:motor|pump|pani)$/i.test(h.asset)&&causal&&hs.some(x=>x.d.id==="kelectric"&&x.start<causal.index)&&h.start>=causal.index&&!/\b(?:sewer|gutter|manhole|pipeline|water\s+main|supply\s+band)\b/i.test(span)){
   add(h.d.id,"consequence","POWER_DEPENDENCY");continue;
  }
  if(h.d.id==="kmc"&&causal&&hs.some(x=>x.d.id==="kwsc"&&x.start<=causal.index)&&h.start>=causal.index&&!/\b(?:toot\w*|potholes?|gaddh\w*|khadd\w*|dhans\w*|crack\w*)\b/i.test(span)){
   add(h.d.id,"consequence","WATER_ON_ROAD");continue;
  }
  if(h.d.id==="kwsc"&&/^(?:pani|water)$/i.test(h.asset)&&hs.some(x=>x.d.id==="kelectric")&&/\b(?:motor|pump)\b/i.test(t)&&!/\b(?:main|pipeline|sewer|gutter|manhole|supply\s+band)\b/i.test(span)){
   if(causal||/\b(?:feeder|bijli|light)\b[^.!?;]{0,45}\b(?:band|gayab|down|fault|kharabi)\b/i.test(t)){
    add(h.d.id,"consequence","POWER_DEPENDENCY");continue;
   }
  }
  if(!fault&&request.test(span)&&h.d.id==="kwsc"&&/^(?:manhole|gutter)$/i.test(h.asset)&&/\bdhakkan\b/i.test(span))fault=true;
  if(fault){
   if(historical.test(span)&&!continued.test(span)&&!request.test(span)&&/\b(?:tha|thi|thay|were|was)\b/i.test(span))add(h.d.id,"uncertain","HISTORICAL_UNRESOLVED");
   else add(h.d.id,"active","ASSET_PREDICATE");
  } else if(historical.test(span)&&/\b(?:masla|issue|fault|kharabi|problem)\b/i.test(span)&&!continued.test(span))add(h.d.id,"uncertain","HISTORICAL_UNRESOLVED");
  else add(h.d.id,"context","NO_LOCAL_DEFECT");
 }
 // Generic road damage predicates with no named road asset (pothole/gaddha)
 // are acceptable only when no other subject owns the predicate.
 if(!hs.length&&domains[0].direct.test(t)&&!explicitNeg.test(t))add("kmc","active","DIRECT_ROAD_DEFECT");
 return out;
}
export function analyzeAssertions(text:string):Analysis{
 const assertions:Assertion[]=[];const parts=clauses(text);
 let uncertain=uncertainPattern.test(text)||dangling.test(text);
 if(parts.length>24)return {assertions:[],active:[],uncertain:true,reason:"CLAUSE_LIMIT",coverage:false};
 for(const part of parts)assertions.push(...assertionsFor(part));
 // Resolve a completed repair only within a distinct clause. If later active
 // evidence refers to the same agency, both are retained (possible recurrence).
 const active=order(assertions.filter(a=>a.status==="active").map(a=>a.department));
 // A historical subject may be current if the narrative explicitly asks both
 // departments to act. Otherwise defer ambiguity, not silently choose.
 // A contrast followed by an explicit anaphoric normal state may close the immediately preceding past issue, never a remote subject.
 for(let i=0;i<parts.length-1;i++){
  const p=parts[i],next=parts[i+1];
  if(!historical.test(p.text)||!/^\s*(?:ab|now)\s+(?:bilkul\s+)?(?:theek|sahi|fixed|repaired|resolved)\s+(?:hai|hain|now)?\s*$/i.test(next.text))continue;
  const prior=assertions.filter(a=>a.start===p.start&&a.end===p.end&&a.status==="uncertain");
  if(order(prior.map(a=>a.department)).length===1&&!hits(normalizeRomanUrduText(next.text)).length&&!uncertainPattern.test(text))for(const a of prior){a.status="resolved";a.rule="ADJACENT_COMPLETION";}
 }
 const history=assertions.filter(a=>a.status==="uncertain");
 if(history.some(a=>!active.includes(a.department))&&!/\b(?:dono\s+ki\s+shikayat|dono\s+ki\s+repair|both\s+(?:issues|need\s+repair))\b/i.test(text))uncertain=true;
 // An explicit unresolved second complaint is not absorbed into a known route.
 if(/\b(?:aur\s+(?:aik\s+)?aur\s+masla|doosra\s+masla|another\s+(?:issue|problem))\b[^.!?;]{0,80}\b(?:baad\s+mein|something\s+is\s+wrong|something\s+else|pata\s+nahi)\b/i.test(text))uncertain=true;
 // A clause mentioning only a contextual object can coexist with a grounded
 // issue. A separate explicit unresolved fault with no classified assertion cannot.
 if(/\b(?:something\s+else\s+is\s+(?:also\s+)?wrong|aik\s+aur\s+masla)\b/i.test(text))uncertain=true;
 const coverage=parts.every(p=>{
  const t=normalizeRomanUrduText(p.text);
  if(assertions.some(a=>a.start===p.start&&a.end===p.end&&a.status!=="context"))return true;
  return !/\b(?:doosr[ai]\s+(?:masla|fault)|another\s+(?:issue|problem)|alag\s+(?:issue|masla)|fault\s+hai|kharabi\s+hai)\b/i.test(t);
 });
 return {assertions,active,uncertain,reason:uncertain?"UNCERTAIN_ASSERTION":!coverage?"UNACCOUNTED_ASSERTION":null,coverage};
}
