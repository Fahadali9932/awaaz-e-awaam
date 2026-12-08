/**
 * V4 domain ontology for civic infrastructure. Match an owned asset and a
 * compatible fault, not a department word in isolation. Broad categories are
 * maintained separately from the statistical model and discourse policy.
 * Research only; no live routing.
 */
import {canonicalize} from "./concepts.ts";
import {type DepartmentId} from "../../supabase/functions/_shared/v11-engine.ts";
type Rule=[RegExp,string];
const expansions:Rule[]=[
 [/پلاسٹک/gu," plastic "],[/سروس/gu," service "],
 [/\b(yeh?|ab|aaj|kal|roz|raat|subah|public|municipal|residential|underground|service|gas|water|electric|road|underpass|feeder)(?=(?:baat|yeh?|feeder|transformer|sewer|gutter|water|pipe|pipeline|wire|cable|service|chulh(?:a|ay|e)|plot|bar|ki|ka|ke)\b)/giu,"$1 "],

 [/(?:غیر\s+مجاز|غیر\s+منظور\s+شدہ)/gu," illegal "],
 [/پلاز[اہ]/gu," plaza "],[/پلاٹ/gu," plot "],[/چھت/gu," roof "],[/رہائشی/gu," residential "],
 [/انڈر\s*پاس/gu," underpass "],[/ڈیوائیڈر/gu," divider "],[/بکھر[ےی]?/gu," scattered "],
 [/چنگار[ییاں]+/gu," sparks "],[/ٹرپ/gu," trip "],[/زنگ/gu," corrosion "],[/بجھ/gu," extinguish "],[/لو(?=\s|$)/gu," flame "],
 [/کنکشن/gu," connection "],[/بلدیاتی/gu," municipal "],[/لائن/gu," line "],
 [/گندگی/gu," garbage "],[/جمع/gu," accumulated "],[/سڑ[یے]/gu," rotten "],[/پڑی/gu," pari "],
 [/دھنس/gu," dhans "],[/بلا[کک]/gu," block "],[/حص[ہے]/gu," section "],
 [/چلنا/gu," chalna "],[/رک/gu," ruk "],[/خرابی/gu," fault "],
 [/\b(?:chingari|chingarian|chingaari|arcing)\b/giu," sparks "],
 [/\b(?:bujh\w*|going\s+out|extinguished|extinguishes)\b/giu," extinguish "],
 [/\b(?:zang|rusted|corroded|corrosion)\b/giu," corrosion "],
 [/\b(?:bikhre|bikhra|scattered|dislodged)\b/giu," scattered "],
 [/\b(?:raddi|litter|refuse|rubbish|kura|kachraa|kachray|kachre)\b/giu," garbage "],
 [/\b(?:chhat|roofing|roof\s+slab)\b/giu," roof "],
 [/\b(?:ghayab|ghaib|gayab)\b/giu," missing "],
 [/\b(?:ruptured|rupture)\b/giu," burst "],
 [/\b(?:subsided|subsidence|sunken)\b/giu," dhans "],
 [/\b(?:peeling|peeling\s+away|ukhar\w*)\b/giu," damaged "],
 [/\b(?:accumulated|accumulation|piled\s+up)\b/giu," jama "],
 [/\b(?:sadi\s+hui|sada\s+hua|rotting|rotten)\b/giu," rotten "],
 [/\b(?:unauthorised|unauthorized|unlicensed|unapproved)\b/giu," illegal "],
 [/\b(?:failed|failure|malfunction\w*)\b/giu," fault "],
];
export function normalizeV4(input:string):string{
 let s=input.normalize("NFKC").replace(/[\u0640\u064b-\u065f\u0670]/gu,"");
 for(let pass=0;pass<2;pass++)for(const [p,r] of expansions)s=s.replace(p,r);
 s=canonicalize(s);
 return s.replace(/\b(?:gya|gyi|gye)\b/giu,"gaya").replace(/\b(?:thik|thek)\b/giu,"theek").replace(/\s+/gu," ").trim();
}
type Domain={department:DepartmentId;assets:RegExp;defects:RegExp};
const common="broken|toot\\w*|damage\\w*|kharab|fault\\w*|missing|chori|unsafe|gir\\w*|collapse|crack\\w*|dara+r\\w*|repair\\s+chahiye";
const rx=(extra:string)=>new RegExp("\\b(?:"+common+"|"+extra+")\\b","iu");
const ontology:Domain[]=[
 {department:"kelectric",assets:/\b(?:bijli|light|electric(?:ity|al)?|power|transformer|feeder|voltage|phase|cable|wire|taar|pole|khamb\w*|load\s*shedding|distribution\s+(?:box|network)|substation|electric\s+(?:meter|bill))\b/iu,defects:rx("sparks?|spark\\w*|trip\\w*|jal\\w*|burn\\w*|latak\\w*|hang\\w*|band|outage|down|low|zero|kam|zyada|fluctuat\\w*|nahi\\s+aa|kaat\\w*|utar\\w*|ghalat|jhuk\\w*")},
 {department:"kmc",assets:/\b(?:road|sarak|street\s+lights?|street\s+lamp|municipal\s+lamp|footpath|pavement|potholes?|gaddh\w*|khadd\w*|traffic\s+signal|public\s+park|bridge|pul|underpass|flyover|divider|median|asphalt|sidewalk|stormwater|drain|nala|naala|railing)\b/iu,defects:rx("potholes?|gaddh\\w*|khadd\\w*|dhans\\w*|scattered|blocked|obstruct\\w*|qabza|encroach\\w*|illegal|band|andhera|jama|choke\\w*")},
 {department:"kwsc",assets:/\b(?:pani|water|sewer(?:age)?|sewage|gutter|manhole|tap|nal|pipeline|pipe|tanki|dhakkan|water\s+connection|water\s+valve)\b/iu,defects:rx("leak\\w*|phat\\w*|burst|overflow\\w*|choke\\w*|blocked|band|nahi\\s+(?:aa|bhar|mil)|low|kam|pressure\\s+(?:\\w+\\s+){0,2}kam|contaminat\\w*|ganda|dirty|black|kala|backflow|jam|ubal\\w*|kaat\\w*")},
 {department:"ssgc",assets:/\b(?:gas|chulh\w*|flame|regulator|ssgc|gas\s+meter)\b/iu,defects:rx("leak\\w*|phat\\w*|burst|boo|badboo|smell|extinguish\\w*|band|low|zero|kam|kamzor|weak|nahi\\s+(?:aa|jal|mil)|kaat\\w*|ghalat|corrosion")},
 {department:"sswmb",assets:/\b(?:garbage|kachra|kachr\w*|waste|trash|kura|safai|cleaning|sweeper|dust\\s*bin|bins?|dumpster|dump|dead\\s+animal|janwar|laash|carcass|collection\\s+truck|furniture)\b/iu,defects:rx("jama|dher|pile|pari|para|overflow\\w*|bhar\\w*|badboo|taffun|rotten|smoke|jal\\w*|nahi\\s+(?:uth\\w*|aa\\w*|ho|hui|kar\\w*)|na\\s+hone|uncollected")},
 {department:"sbca",assets:/\b(?:building|imarat|construction|tameer|builder|floors?|manzil\\w*|pillar|wall|deewar|balcony|foundation|excavation|chh?ajja|plot|plaza|roof|structural|plans)\b/iu,defects:rx("illegal|ghair\\s*qanooni|gheir\\s*qanooni|bina\\s+(?:approval|noc|permit|permission)|baghair\\s+(?:approval|permission|noc)|extra\\s+floor|dhans\\w*|khasta|khatra|failing|violation")},
];
export type Match={department:DepartmentId;asset:boolean;fault:boolean;context:boolean};
export function ontologyEvidence(text:string):Match[]{
 const t=normalizeV4(text);
 const out:Match[]=[];
 for(const d of ontology){
  let local=t;
  if(d.department==="kelectric")local=local.replace(/\bstreet\s+(?:lights?|lamp)\b/giu," ");
  if(d.department==="kwsc")local=local.replace(/\bgas\s+(?:(?:ki|ka|ke)\s+)?(?:service\s+|distribution\s+)?(?:pipe(?:line)?|line|valve)\b/giu," gas ");
  if(d.department==="sbca")local=local.replace(/\b(?:underpass|bridge|pul|road|sarak)\s+(?:(?:ki|ka|ke)\s+)?(?:retaining\s+)?(?:wall|deewar|railing|blocks?)\b/giu," ");
  if(d.department==="kmc")local=local.replace(/\b(?:road|sarak|footpath|bridge|pul)\s+(?:ke\s+(?:paas|qareeb)|par|mein|pe)\s+(?=(?:pani|water|sewer|gutter|gas|bijli|garbage|kachra|wire|transformer)\b)/giu," ");
  // Remove pure landmark and addressee references, but keep a subsequent
  // explicit mention of the same asset if present.
  const hit=d.assets.exec(local);
  if(!hit)continue;
  const tail=local.slice(hit.index+hit[0].length);
  const context=/^\s+(?:ke\s+(?:paas|qareeb|saamne|samne|saath|sath)|ko\s+(?:pehle\s+)?(?:bhi\s+)?bataya)\b/iu.test(tail)&&!d.assets.test(tail);
  out.push({department:d.department,asset:true,fault:d.defects.test(local),context});
 }
 return out;
}
