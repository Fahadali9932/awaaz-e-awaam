/**
 * Separately authored specification-based evaluation. No imports from training
 * generation, learners, normalizers, or routing engines. Labels come from
 * semantic graphs; synthetic and same-author, not human ground truth.
 */
import {type Scenario,type Dept,type Unit,type Issue,routeGraph,canonicalKey} from "./contracts.ts";
type P=[string,string,string];
type F={key:string;dept:Dept;p:P;context:P};
const families:F[]=[
 {key:"e-electrical-burn",dept:"kelectric",p:["distribution box se dhuwan nikal raha aur fuse jal chuka","بجلی کے ڈسٹری بیوشن باکس سے دھواں نکل رہا ہے","smoke is coming out of the electricity distribution box"],context:["bijli ke meter ke samne","بجلی کے میٹر کے سامنے","outside the electricity meter enclosure"]},
 {key:"e-electrical-phase",dept:"kelectric",p:["teen phase mein aik gayab hai","تین فیز میں سے ایک غائب ہے","one of the electrical phases is missing"],context:["transformer ke nazdeek","ٹرانسفارمر کے قریب","near the transformer"]},
 {key:"e-road-drain",dept:"kmc",p:["barish ka naala mitti se band para hai","بارش کا نالہ مٹی سے بند پڑا ہے","the stormwater drain is blocked by silt"],context:["sarak ke kone mein","سڑک کے کونے میں","at the edge of the road"]},
 {key:"e-road-bridge",dept:"kmc",p:["pul ki railing ukhar kar gir rahi hai","پل کی ریلنگ ٹوٹ کر گر رہی ہے","the bridge railing is breaking away"],context:["pul ke paas","پل کے پاس","beside the bridge"]},
 {key:"e-water-contamination",dept:"kwsc",p:["nal se badbudaar kala pani mil raha hai","نل سے بدبودار کالا پانی آ رہا ہے","the tap is delivering foul black water"],context:["pani ki tanki ke qareeb","پانی کی ٹنکی کے قریب","near the water tank"]},
 {key:"e-water-backflow",dept:"kwsc",p:["sewer ka ganda pani washroom mein wapis bhar raha","سیوریج کا گندا پانی غسل خانے میں واپس آ رہا ہے","sewage is flowing back into the bathroom"],context:["gutter ke saath","گٹر کے ساتھ","beside the sewer"]},
 {key:"e-gas-billing",dept:"ssgc",p:["gas bill mein ghalat reading darj hui","گیس کے بل میں غلط ریڈنگ درج ہوئی","the gas bill contains an incorrect meter reading"],context:["gas ke meter ke saamne","گیس کے میٹر کے سامنے","in front of the gas meter"]},
 {key:"e-gas-cutoff",dept:"ssgc",p:["sui gas ka connection kaat diya gaya","سوئی گیس کا کنکشن کاٹ دیا گیا ہے","the piped gas connection was disconnected"],context:["gas line ke nazdeek","گیس کی لائن کے قریب","near the gas line"]},
 {key:"e-waste-burning",dept:"sswmb",p:["kachra jala rahe hain aur dhuwan phail raha hai","کچرا جلایا جا رہا ہے اور دھواں پھیل رہا ہے","municipal waste is being burned and smoke is spreading"],context:["kachray ke dabbe ke qareeb","کچرے کے ڈبے کے قریب","near the waste container"]},
 {key:"e-waste-sweeping",dept:"sswmb",p:["safai wala gali saaf nahi karta","صفائی والا گلی صاف نہیں کرتا","the municipal street sweeping service has stopped"],context:["kachra uthane ki gaari ke paas","کچرا اٹھانے کی گاڑی کے پاس","near the garbage collection truck"]},
 {key:"e-building-setback",dept:"sbca",p:["building setback pe qabza kar ke tameer ho rahi hai","عمارت کی مقررہ حد پر غیر قانونی تعمیر ہو رہی ہے","construction is illegally occupying the building setback"],context:["imarat ke neeche","عمارت کے نیچے","below the building"]},
 {key:"e-building-sealed",dept:"sbca",p:["sealed imarat mein dobara tameer shuru ho gayi","سیل شدہ عمارت میں دوبارہ تعمیر شروع ہو گئی","construction has resumed in a sealed building"],context:["building ke saamne","عمارت کے سامنے","outside the building"]},
];
const intro=[["Meri arz sunain: ","Kal office gaya tha. ","Bohat tang aa gaye hain. ",""],["میری گزارش سنیں۔ ","کل دفتر گیا تھا۔ ","ہم بہت پریشان ہیں۔ ",""],["Please consider this report. ","Nobody has responded yet. ","We have asked several times. ",""]];
const tail=[[". Is par karwai ki jaye.",". Kisi ko bhej dein.",". Kab tak aisa hoga?"],["۔ کارروائی کی جائے۔","۔ کوئی عملہ بھیجیں۔","۔ آخر کب تک؟"],[". Please arrange the appropriate repair.",". Kindly investigate.",". We need an update."]];
const independent=[[". Is ke ilawa ",". Dusri jagah ","; Alag se "],["۔ اس کے علاوہ ","۔ دوسری جگہ ","۔ الگ سے "],[". A separate problem is ",". In addition, ","; Independently, "]];
const neg=[
 (p:string)=>"Main yeh nahi keh raha ke "+p+"; yeh ghalat khabar hai",
 (p:string)=>"میں یہ نہیں کہہ رہا کہ "+p+"؛ یہ غلط خبر ہے",
 (p:string)=>"It is false that "+p+"; that is not the complaint"
];
const resolved=[
 (p:string)=>"Pehle shikayat thi: "+p+", lekin kaam mukammal ho gaya aur ab sab theek hai",
 (p:string)=>"پہلے شکایت تھی: "+p+"، لیکن کام مکمل ہو گیا اور اب سب ٹھیک ہے",
 (p:string)=>"The old report said "+p+", but the repair is complete and the problem is gone"
];
const uncertain=[
 (p:string)=>"Pata nahi ab bhi "+p+" ya sirf afwah hai",
 (p:string)=>"پتہ نہیں اب بھی "+p+" یا صرف افواہ ہے",
 (p:string)=>"I cannot confirm whether "+p+" or whether this is only a rumour"
];
const effects:Record<Dept,{dept:Dept;p:P}>={
 kelectric:{dept:"kwsc",p:["natije mein ghar ki pani motor ruk gayi","نتیجے میں پانی کی موٹر رک گئی","consequently the water pump stopped"]},
 kwsc:{dept:"kmc",p:["natije mein pani raste par beh raha hai","نتیجے میں پانی سڑک پر بہہ رہا ہے","consequently water is running across the street"]},
 kmc:{dept:"sswmb",p:["natije mein safai gaari rasta nahi pa rahi","نتیجے میں صفائی کی گاڑی راستہ نہیں پا رہی","consequently the refuse truck cannot get through"]},
 ssgc:{dept:"kmc",p:["natije mein sarak se log door reh rahe hain","نتیجے میں لوگ سڑک سے دور رہ رہے ہیں","consequently people are avoiding the road"]},
 sswmb:{dept:"kmc",p:["natije mein footpath par chalna mushkil hai","نتیجے میں فٹ پاتھ پر چلنا مشکل ہے","consequently the sidewalk is difficult to use"]},
 sbca:{dept:"kmc",p:["natije mein footpath istemal nahi ho sakta","نتیجے میں فٹ پاتھ استعمال نہیں ہو سکتا","consequently the sidewalk cannot be used"]},
};
function random(seed:number){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
export function buildEvaluation(count:number,seed:number):Scenario[]{
 const rand=random(seed),pick=<T,>(a:readonly T[])=>a[Math.floor(rand()*a.length)];
 const rows:Scenario[]=[],seen=new Set<string>();
 const languages=["roman_urdu","urdu","english"] as const;
 const kinds=["single","dual","negated","resolved","context","causal","causal_independent","mandatory_review"];
 const emit=(s:Scenario)=>{const key=canonicalKey(s.text);if(seen.has(key))return false;seen.add(key);rows.push(s);return true;};
 const join=(units:Unit[])=>units.map(u=>u.text).join(" ");
 const make=(id:string,li:number,bucket:string,units:Unit[],pair?:Scenario["pair"]):Scenario=>({id,partition:"evaluation",language:languages[li],bucket,units,text:join(units),expected:routeGraph(units),pair});
 let attempt=0;
 while(rows.length<count){
  if(++attempt>count*100)throw Error("evaluation generation exhausted");
  const j=Math.floor(rows.length/2),li=j%3,bucket=kinds[Math.floor(j/3)%kinds.length],a=pick(families),b=pick(families.filter(f=>f.dept!==a.dept)),c=pick(families.filter(f=>f.dept!==a.dept&&f.dept!==b.dept));
  let i=0;
  const issue=(f:F,role:Issue["role"]):Issue=>({id:"u"+i++,dept:f.dept,role,family:f.key});
  const active=(f:F):Unit=>({text:f.p[li],issues:[issue(f,"active")]});
  const units:Unit[]=[active(a)];
  if(bucket==="dual"||bucket==="causal_independent")units.push(active(b));
  if(bucket==="negated"||bucket==="resolved")units.push({text:(bucket==="negated"?neg:resolved)[li](b.p[li]),issues:[issue(b,bucket==="negated"?"denied":"resolved")]});
  if(bucket==="context"){units[0].text=b.context[li]+", "+units[0].text;units[0].issues.unshift(issue(b,"context"));}
  if(bucket==="causal"||bucket==="causal_independent"){const e=effects[a.dept];units[0].text+=" "+e.p[li];units[0].issues.push({id:"u"+i++,dept:e.dept,role:"consequence",family:"e-effect-"+a.dept,parent:units[0].issues.find(x=>x.role==="active")!.id});}
  if(bucket==="mandatory_review"){if(rand()<.5)units.push(active(b),active(c));else units.push({text:uncertain[li](b.p[li]),issues:[issue(b,"uncertain")]});}
  // Render metadata and connectors after graph construction; do not feed the
  // labels, roles or family IDs into the classifier.
  units[0].text=pick(intro[li])+Math.floor(rand()*80+1)+(li===0?" din se ":li===1?" دن سے ":" days: ")+units[0].text;
  for(let k=0;k<units.length-1;k++)units[k].text+=pick(independent[li]).trimEnd();
  units[units.length-1].text+=pick(tail[li]);
  const base=make("eval-"+j+"-base",li,bucket,units);
  if(seen.has(canonicalKey(base.text)))continue;
  const changed=structuredClone(units);
  // Semantic invariance: harmless framing/typographic perturbations. Or add
  // an explicitly independent active fault, which must change graph routing.
  let relation:NonNullable<Scenario["pair"]>["relation"]="invariant";
  if(j%4===0&&base.expected!=="defer"&&!base.expected.includes(c.dept)){
   changed[changed.length-1].text+=independent[li][0].trimEnd();
   changed.push({text:c.p[li]+(li===1?"۔":"."),issues:[{id:"new",dept:c.dept,role:"active",family:c.key}]});
   relation="changed";
  }else if(j%3===0){
   changed[0].text=(li===0?"Suno, ":li===1?"سنیے، ":"Attention: ")+changed[0].text;
  }else{
   changed[changed.length-1].text+=(li===0?" Allah ke liye jawab dein.":li===1?" براہ کرم جواب دیں۔":" Please reply when possible.");
  }
  const pair=make("eval-"+j+"-pair",li,bucket,changed,{baseId:base.id,relation});
  if(seen.has(canonicalKey(pair.text)))continue;
  if(relation==="invariant"&&!sameGraph(base,pair)||relation==="changed"&&sameGraph(base,pair))throw Error("invalid metamorphic relation");
  emit(base);if(rows.length<count)emit(pair);
 }
 return rows;
}
function sameGraph(a:Scenario,b:Scenario){return JSON.stringify(a.expected)===JSON.stringify(b.expected);}
