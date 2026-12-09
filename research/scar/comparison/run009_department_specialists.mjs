// Department-by-department research specialists; no label lookup, no production writes.
import {assessComplaintDraft,normalizeRomanUrduText} from './archive/supabase/functions/_shared/v11-engine.ts';
import {applyV30_1RoutingGuard} from './archive/tools/ai_factory/run007/v30_1-routing-guard.ts';
import {singleFocus} from './run009_single_focus.mjs';
export const ORDER=['kelectric','kmc','kwsc','ssgc','sswmb','sbca'];
// Bounded asset + active-fault evidence. A department name alone is never sufficient.
// These are research rules, not a complete grammar or a jurisdiction guarantee.
const rules={
kelectric:[
/\b(?:bijli|light|electricity|current|power\s+supply)\s+(?:(?:bhi|bilkul|abhi|roz|phir|se|hi)\s+){0,3}(?:nahi\s+(?:aa\s+rah[ai]|aati|aayi|hai)|aa\s+rah[ai]\s+nahi|band|gayab|chali\s+gayi)\b/,
/\b(?:bijli|light)\s+aa\s+rah[ai]\s+nahi\b/,
/\b(?:transformer|feeder)\b[^.!?;]{0,38}\b(?:trip|jal|blast|dhuwan|dhuan|chingari|spark|tel\s+tapak|kharab|band)\w*\b/,
/\b(?:electric\s+)?(?:khamb[aeoy]|taar|wire)\b[^.!?;]{0,35}\b(?:spark\w*|chingari\w*|current|latak\w*|nangi|toot)\b/,
/\bvoltage\b[^.!?;]{0,35}\b(?:kam|low|gir\w*|fluctuat\w*|zyada|up\s+down)\b|\b(?:kam|low)\s+voltage\b/
],
kmc:[
/\b(?:sarak|road|sadak|footpath|paidal\s+(?:rasta|patri)|public\s+rasta)\b[^.!?;]{0,52}\b(?:toot|tut\w*|ukha?r\w*|dhans\w*|gaddh?\w*|khadd\w*|pothole\w*|kharab)\b/,
/\b(?:gali|rasta)\s+ki\s+(?:pakki\s+satah|satah|farsh)\b[^.!?;]{0,45}\b(?:ukha?r\w*|toot|dhans\w*)\b/,
/\b(?:street\s*light\w*|public\s+(?:rastay\s+ki\s+)?batti\w*|gali\s+ki\s+batti\w*)\b[^.!?;]{0,30}\b(?:nahi\s+jal\w*|bujh\w*|band|kharab)\b/,
/\b(?:barsati\s+nala|stormwater\s+drain)\b[^.!?;]{0,35}\b(?:band|jam|choke|block\w*)\b/,
/\b(?:pul|bridge|flyover)\s+ki\s+railing\b[^.!?;]{0,25}\b(?:toot|gayab|kharab)\b/
],
kwsc:[
/\b(?:pani|water)(?:\s+ki\s+supply)?\s+(?:(?:bhi|bilkul|abhi|phir)\s+){0,3}(?:nahi\s+(?:aa\s+rah[ai]|aata|mil\w*|hai)|band|gayab)\b/,
/\b(?:nal|tap)\s+khol\w*[^.!?;]{0,50}\b(?:hawa\s+nikal\w*|boond\s+bhi\s+nahi)\b/,
/\b(?:peel\w*|maila|ganda|kala|bhoor\w*|badboodar)\s+(?:rang\s+ka\s+)?pani\b[^.!?;]{0,30}\b(?:aa|nikal|mil)\w*\b/,
/\b(?:pani|water)\s+(?:ki\s+)?(?:main\s+)?(?:pipe|pipeline|line)\b[^.!?;]{0,35}\b(?:phat|leak\w*|beh\w*|zaya)\b/,
/\b(?:sewer|gutter|manhole|sewerage)\b[^.!?;]{0,45}\b(?:jam|choke|overflow|ubal\w*|dhakkan\s+gayab|band|bahar\s+nikal)\b/,
/\b(?:pani|water)\s+(?:ka\s+)?pressure\b[^.!?;]{0,25}\b(?:kam|low|zero)\b/
],
ssgc:[
/\b(?:sui\s+|natural\s+|piped\s+)?gas\s+(?:ki\s+supply\s+)?(?:(?:bhi|bilkul|subah\s+se|abhi|roz)\s+){0,3}(?:nahi\s+(?:aa\s+rah[ai]|aati|hai)|band|gayab|ruk\w*)\b/,
/\b(?:gas|sui\s+gas)\s+(?:ki\s+)?(?:line|pipe|pipeline|meter|regulator)\b[^.!?;]{0,35}\b(?:leak\w*|ris\w*|phat|boo|hiss)\b/,
/\b(?:sui\s+gas|natural\s+gas|gas)\b[^.!?;]{0,40}\b(?:pressure|aag|flame)\b[^.!?;]{0,22}\b(?:kam|kamzor|low|halki)\b/
],
sswmb:[
/\b(?:kachr[aeoy]|koor[aeoy]|garbage|waste)\b[^.!?;]{0,45}\b(?:jama|dher|uthay\w*\s+nahi|uthayi\s+nahi|nahi\s+utha\w*|collection\s+nahi|bikhr\w*)\b/,
/\b(?:kachr[aeoy]\s+ki\s+|kachra\s+|collection\s+|safai\s+ki\s+)(?:gaari|gari|truck|wala)\b[^.!?;]{0,45}\b(?:nahi\s+aa\w*|nahi\s+ayi|band)\b/,
/\b(?:dustbin|kachra\s+kundi|public\s+bin)\b[^.!?;]{0,40}\b(?:bhar\w*|overflow|bahar\s+nikal\w*|bahar\s+gir\w*)\b/,
/\b(?:public|gali|mohallay)\b[^.!?;]{0,30}\b(?:jharoo\s+)?safai\s+nahi\s+hui\b/
],
sbca:[
/\b(?:imarat|building|plaza|load\s+bearing)\b[^.!?;]{0,65}\b(?:pillar|sutoon|deewar|support|bunyad|chhat|slab)\b[^.!?;]{0,40}\b(?:jhuk\w*|hil\s+gay\w*|daraar|darar|kamzor|gir\w*|hata\s+diya)\b/,
/\b(?:imarat|building|plaza)\b[^.!?;]{0,35}\b(?:girne\s+wali|collapse)\b/,
/\b(?:baghair\s+(?:ijazat|manzoori)|bina\s+(?:approval|ijazat)|illegal)\b[^.!?;]{0,55}\b(?:floor|manzil|tameer|construction)\b/,
/\b(?:approved|manzoor\s+shuda)\s+(?:naqsh\w*|plan)\b[^.!?;]{0,55}\b(?:khilaf|extra|zyada)\b/
]};
const uncertain=/\b(?:agar|shayad|pata\s+nahi|ya|suna\s+hai|kal\s+tak|pehle\s+se\s+theek|wajah\s+se|kyunke|kyunki|jis\s+ki)\b/;
const denied=/\b(?:koi\s+(?:masla|kharabi|issue)\s+nahi|(?:kharab|leak|toot|band|ganda)\s+nahi|ab\s+(?:theek|aa\s+rah[ai])\s+hai|theek\s+ho\s+gay\w*|pehle|kal\s+.*\b(?:tha|thi)\b)\b/;
const privateAsset=/\b(?:lpg|cylinder|fridge|mobile|tv|apni\s+motor|private\s+(?:pump|pipe|wiring)|ghar\s+ki\s+wiring)\b/;
export function strongEvidence(text){
 const n=normalizeRomanUrduText(text).replace(/\bni\b/g,'nahi').replace(/\btransformr\b/g,'transformer').replace(/\b(?:kooray|koora)\b/g,'koora').replace(/\b(?:tut|tuti)\b/g,'toot');
 const parts=n.split(/[.!?;,\n]+|\b(?:aur|or|lekin|magar|jabke|jab\s+ki)\b/).map(x=>x.trim()).filter(Boolean);
 const evidence=new Set();
 for(const part of parts){
  if(uncertain.test(part)||denied.test(part))continue;
  for(const dept of ORDER){
   if(privateAsset.test(part)&&dept!=='sbca')continue;
   if(dept==='kelectric'&&/\b(?:street\s*light|gali\s+ki\s+light)\b/.test(part))continue;
   if(dept==='kwsc'&&/\bbarish\s+ka\s+pani\b/.test(part)&&!/\b(?:sewer|gutter|manhole|water\s+main|pani\s+ki\s+line)\b/.test(part))continue;
   if(rules[dept].some(p=>p.test(part)))evidence.add(dept);
  }
 }
 return [...evidence];
}
export function specialistPolicy(text,model,enabled=ORDER){
 const original=singleFocus(text,model), n=normalizeRomanUrduText(text);
 if(!text.trim()||uncertain.test(n)||original.predicted.length>1)return original;
 if(applyV30_1RoutingGuard(text,original.predicted).hold)return original;
 const u=assessComplaintDraft(text,model);
 if(u.state==='invalid'||u.state==='review'&&u.reason==='OUT_OF_SCOPE'||u.prediction?.reviewReason==='OUT_OF_SCOPE')return original;
 if(u.state==='ask'&&!['describe_issue','landmark_infrastructure_relation'].includes(u.question.id))return original;
 const ev=strongEvidence(text);
 if(ev.length!==1||!enabled.includes(ev[0]))return original;
 const d=ev[0];
 // Do not overwrite a different grounded active fault or existing multi-issue evidence.
 if(u.prediction?.ruleSelectedDepartments?.some(x=>x!==d))return original;
 // Restrict new automatic routes to a compatible guard projection.
 if(applyV30_1RoutingGuard(text,[d]).hold)return original;
 // A different ungrounded automatic prediction is not enough reason to pick a new owner.
 if(!original.review&&original.predicted.length===1&&original.predicted[0]!==d)return original;
 return {predicted:[d],review:false};
}
