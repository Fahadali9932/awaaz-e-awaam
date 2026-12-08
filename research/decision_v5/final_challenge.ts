/** Frozen V5 research oracle. No model imports, no operational complaint data.
 * Scenario-family names are declared disjoint; semantic overlap with broad
 * municipal domains cannot be ruled out. Same-author synthetic, not human gold.
 */
import {type Dept,type Scenario,type Issue,type Unit,routeGraph,canonicalKey,sha256} from "../decision_phase_b/contracts.ts";
type P=[string,string,string];
type F={id:string;d:Dept;t:P};
const deck:F[]=[
 {id:"e-neutral",d:"kelectric",t:["KE ki supply ka neutral taar cut gaya hai, gharon mein voltage kabhi bohat zyada ho jata hai","بجلی کی سپلائی کا نیوٹرل تار کٹ گیا ہے اور وولٹیج بہت بڑھ جاتا ہے","The electric utility's neutral conductor is severed, causing extreme supply voltage"]},
 {id:"e-insulator",d:"kelectric",t:["bijli ke pole par porcelain insulator toot gaya aur supply taar khatarnak tor par neeche aa gaya","بجلی کے کھمبے کا انسولیٹر ٹوٹ گیا اور تار نیچے آ گیا ہے","A damaged insulator on the electricity pole has let the live utility conductor sag"]},
 {id:"e-oil",d:"kelectric",t:["KE ke distribution transformer se oil tapak raha hai aur supply bar bar rukti hai","بجلی کے ٹرانسفارمر سے تیل ٹپک رہا ہے اور سپلائی بار بار رکتی ہے","The electricity distribution transformer is losing insulating oil and interrupting service"]},
 {id:"e-cabinet",d:"kelectric",t:["public electricity distribution cabinet ka darwaza utar gaya hai aur zinda taar khulay hain","بجلی کی تقسیم والی الماری کا دروازہ اتر گیا ہے اور تار کھلے ہیں","The public electric distribution cabinet has lost its cover, leaving live wiring exposed"]},
 {id:"e-phase-overload",d:"kelectric",t:["electricity ki supply ek phase par itni overload hai ke roz breaker girta hai","بجلی کی سپلائی کا ایک فیز اوورلوڈ ہے اور روز بریکر گرتا ہے","The utility supply phase is overloaded and its breaker repeatedly trips"]},
 {id:"e-service-splice",d:"kelectric",t:["bijli ki public service cable ka joint pighal gaya hai aur supply gayab hai","بجلی کی سرکاری سروس کیبل کا جوڑ پگھل گیا اور سپلائی بند ہے","A melted splice on the utility service cable has interrupted electricity"]},
 {id:"m-bollard",d:"kmc",t:["municipal footpath ke protective bollards toot gaye hain aur gaariyan paidal raaste par charhti hain","بلدیاتی فٹ پاتھ کے حفاظتی ستون ٹوٹ گئے ہیں","The municipal footpath's protective bollards have broken and vehicles are entering the pedestrian area"]},
 {id:"m-grate",d:"kmc",t:["barish ke pani wale municipal naalay ki lohay ki jaali gayab hai","بارش کے پانی والے بلدیاتی نالے کی لوہے کی جالی غائب ہے","The municipal stormwater drain grate has disappeared"]},
 {id:"m-kerb",d:"kmc",t:["public sarak ka kinara jis par kerb lagta hai woh toot kar raste mein aa gaya","عوامی سڑک کا کنارہ ٹوٹ کر راستے میں آ گیا ہے","The public road kerb has fractured and fallen into the carriageway"]},
 {id:"m-steps",d:"kmc",t:["municipal paidal pul ke zine ki seedhi ka concrete toot gaya hai","بلدیاتی پیدل پل کے زینے کا کنکریٹ ٹوٹ گیا ہے","A concrete tread on the municipal pedestrian overpass has disintegrated"]},
 {id:"m-island",d:"kmc",t:["sarak ke darmiyan public pedestrian refuge island ka protective curb gir gaya","سڑک کے درمیان پیدل پناہ گاہ کا حفاظتی کنارہ گر گیا ہے","The protective curb of a municipal pedestrian refuge island has collapsed"]},
 {id:"m-playground",d:"kmc",t:["municipal park ke bachon wale jhoolay ka lohay ka frame toot gaya","بلدیاتی پارک کے جھولے کا لوہے کا فریم ٹوٹ گیا ہے","The metal frame of the municipal playground swing has broken"]},
 {id:"w-hydrant",d:"kwsc",t:["KWSC ke public water hydrant ka outlet toot kar pani baha raha hai","بلدیاتی پانی کے ہائیڈرنٹ کا منہ ٹوٹ گیا اور پانی بہہ رہا ہے","A public water-network hydrant outlet is broken and discharging water"]},
 {id:"w-reservoir",d:"kwsc",t:["municipal pani ke reservoir ki outlet pipe ke flange se lagataar pani ris raha hai","بلدیاتی پانی کے ذخیرے کی پائپ کے جوڑ سے پانی رس رہا ہے","The municipal water reservoir outlet flange is continuously leaking"]},
 {id:"w-airvalve",d:"kwsc",t:["public water main ka air valve jam ho gaya aur aagay pani nahi pahunch raha","پانی کی سرکاری مین لائن کا ایئر والو جام ہو گیا ہے","The municipal water main air valve is stuck and downstream supply is interrupted"]},
 {id:"w-pumpstation",d:"kwsc",t:["KWSC ki sewer pumping station ki municipal pump assembly band ho gayi hai","سیوریج پمپنگ اسٹیشن کا بلدیاتی پمپ بند ہو گیا ہے","The public sewerage pumping station's pump assembly has failed"]},
 {id:"w-sewer-joint",d:"kwsc",t:["municipal sewer ke underground joint se ganda pani nikal raha hai","بلدیاتی سیوریج کے زیر زمین جوڑ سے گندا پانی نکل رہا ہے","Wastewater is escaping from an underground municipal sewer joint"]},
 {id:"w-sediment",d:"kwsc",t:["public water supply se nal mein ret aur mitti aa rahi hai","بلدیاتی پانی کی سپلائی سے نل میں ریت اور مٹی آ رہی ہے","The municipal drinking-water supply is carrying sand and sediment into taps"]},
 {id:"g-station",d:"ssgc",t:["SSGC ke public gas pressure station se gas risne ki boo aa rahi hai","گیس کے پریشر اسٹیشن سے گیس رسنے کی بو آ رہی ہے","Natural gas is leaking at the public gas pressure station"]},
 {id:"g-riser",d:"ssgc",t:["gas company ki service riser pipe ke joint se hiss ki awaz aur gas nikal rahi hai","گیس کمپنی کے سروس پائپ کے جوڑ سے گیس نکل رہی ہے","The gas utility service riser joint is hissing and leaking natural gas"]},
 {id:"g-meter-seal",d:"ssgc",t:["SSGC gas meter ke inlet ka seal kharab hai aur gas leak ho rahi hai","گیس میٹر کے داخلے کی سیل خراب ہے اور گیس نکل رہی ہے","The gas utility meter inlet seal has failed and is leaking"]},
 {id:"g-main-valve",d:"ssgc",t:["public gas main ka isolation valve jam hai aur supply restore nahi ho rahi","گیس کی سرکاری مین لائن کا والو جام ہے اور سپلائی بحال نہیں ہو رہی","The gas distribution main isolation valve is stuck and service cannot be restored"]},
 {id:"g-flange",d:"ssgc",t:["gas company ki gali wali supply pipe ka flange loose hai aur gas bahar aa rahi","گیس کمپنی کی سپلائی پائپ کا جوڑ ڈھیلا ہے اور گیس نکل رہی ہے","A loose flange on the gas utility street pipe is releasing gas"]},
 {id:"g-regulator-vent",d:"ssgc",t:["gas company ka regulator vent lagataar gas chhor raha hai","گیس کمپنی کے ریگولیٹر سے مسلسل گیس نکل رہی ہے","The gas utility pressure regulator vent is continuously releasing gas"]},
 {id:"s-transfer",d:"sswmb",t:["solid waste transfer point par refuse containers khaali nahi kiye ja rahe aur kachra bahar pada hai","کچرا منتقل کرنے کے مرکز پر ڈبے خالی نہیں کیے جا رہے","Refuse containers at the municipal solid-waste transfer point are not being emptied"]},
 {id:"s-market-organic",d:"sswmb",t:["market ke fruit stalls ka sada hua kachra collection walay nahi le gaye","بازار کے پھلوں کے ٹھیلوں کا سڑا ہوا کچرا نہیں اٹھایا گیا","Rotting organic refuse from market stalls has been left uncollected"]},
 {id:"s-skip",d:"sswmb",t:["SSWMB ka bada skip container bhar kar road par kachra gira raha hai","کچرے کا بڑا کنٹینر بھر کر باہر کچرا گرا رہا ہے","The municipal waste skip is overfilled and spilling refuse"]},
 {id:"s-missed-route",d:"sswmb",t:["waste collection walay apni gaari le kar is block mein nahi aaye aur household rubbish pada hai","کچرا اٹھانے والی گاڑی اس بلاک میں نہیں آئی اور گھریلو کچرا پڑا ہے","The collection crew has missed this block, leaving household rubbish uncollected"]},
 {id:"s-illegal-dump",d:"sswmb",t:["public khaali jagah par solid waste ka dhair phenk diya gaya aur koi nahi uthata","عوامی خالی جگہ پر ٹھوس کچرے کا ڈھیر پھینک دیا گیا ہے","An unauthorized pile of solid municipal refuse has been dumped on public land and remains there"]},
 {id:"s-sweeping-route",d:"sswmb",t:["municipal sweeping crew ne market ke walkway ki safai karna chhor diya hai","بلدیاتی صفائی کے عملے نے بازار کے پیدل راستے کی صفائی چھوڑ دی ہے","Municipal sweeping service has stopped cleaning the market pedestrian walkway"]},
 {id:"b-column-removal",d:"sbca",t:["builder load bearing pillar kaat raha hai aur approved structural plan nahi hai","بلڈر بوجھ اٹھانے والا ستون کاٹ رہا ہے اور منظور شدہ نقشہ نہیں ہے","A builder is removing a load-bearing column without an approved structural plan"]},
 {id:"b-cantilever",d:"sbca",t:["imarat ka bahar nikla hua cantilever slab jhuk gaya hai aur girne ka khatra hai","عمارت کا باہر نکلا ہوا سلیب جھک گیا اور گرنے کا خطرہ ہے","A building's cantilever slab has visibly deflected and is at risk of collapse"]},
 {id:"b-basement",d:"sbca",t:["builder approved design ke baghair basement ko aur gehra khod raha hai","بلڈر منظور شدہ نقشے کے بغیر تہہ خانہ مزید گہرا کھود رہا ہے","A basement is being excavated deeper without the required approved design"]},
 {id:"b-exit",d:"sbca",t:["building ki approved emergency exit ko builder ne gair qanooni deewar bana kar band kar diya","عمارت کا منظور شدہ ہنگامی راستہ غیر قانونی دیوار بنا کر بند کر دیا گیا ہے","The builder has blocked the building's approved emergency exit with unauthorized construction"]},
 {id:"b-rebar",d:"sbca",t:["imarat ke structural beam ka concrete gir raha hai aur zung laga sariya nazar aa raha hai","عمارت کی شہتیر کا کنکریٹ گر رہا ہے اور زنگ آلود سریا ظاہر ہے","Concrete is spalling from a structural building beam and exposing corroded reinforcement"]},
 {id:"b-conversion",d:"sbca",t:["residential building ko bina approval commercial units mein tabdeel karne ki tameer chal rahi hai","رہائشی عمارت کو بغیر منظوری تجارتی حصوں میں تبدیل کرنے کی تعمیر جاری ہے","Unauthorized building work is converting a residential property into commercial units"]},
];
const effect:Record<Dept,{d:Dept;t:P}>={
 kelectric:{d:"kwsc",t:["jis ke natijay mein pani ki electric motor nahi chalti","جس کے نتیجے میں پانی کی موٹر نہیں چلتی","which in turn prevents the water pump from operating"]},
 kmc:{d:"sswmb",t:["isi band raste ki wajah se kachra collection ki gaari andar nahi aa sakti","اسی بند راستے کی وجہ سے کچرا گاڑی اندر نہیں آ سکتی","as a direct consequence the waste collection vehicle cannot reach the area"]},
 kwsc:{d:"kmc",t:["isi leakage ki wajah se sadak par pani aa gaya, sadak apni jagah theek hai","اسی رساؤ کی وجہ سے سڑک پر پانی آ گیا ہے، سڑک ٹھیک ہے","as a consequence water covers the road, whose surface itself is intact"]},
 sbca:{d:"kmc",t:["isi construction ki wajah se paidal guzarnay ka rasta ruk raha hai","اسی تعمیر کے باعث پیدل گزرنے کا راستہ بند ہو رہا ہے","as a consequence pedestrians cannot use the walkway"]},
 ssgc:{d:"kmc",t:["isi gas leakage ke sabab logon ka road se guzarna mushkil hai","اسی گیس کے رساؤ کے سبب سڑک سے گزرنا مشکل ہے","as a consequence pedestrians avoid the street"]},
 sswmb:{d:"kmc",t:["isi waste ki wajah se public footpath se guzarna mushkil ho gaya","اسی کچرے کے باعث فٹ پاتھ سے گزرنا مشکل ہے","as a consequence the public sidewalk cannot be used easily"]},
};
const lead:P=["Meri asal shikayat yeh hai: ","میری اصل شکایت یہ ہے: ","The actual issue I am reporting is this: "];
const sep:P=[". Is se bilkul alag, doosray block mein ","۔ اس سے بالکل الگ دوسرے بلاک میں ",". Quite independently, in another block, "];
const deny=(t:string,l:number)=>[ "Logon ne kaha "+t+", magar yeh baat bilkul ghalat hai. Is ki koi shikayat nahi", "لوگوں نے کہا "+t+"، مگر یہ بات بالکل غلط ہے۔ اس کی کوئی شکایت نہیں", "It has been claimed that "+t+", but that claim is false; there is no such fault"][l];
const done=(t:string,l:number)=>["Purani shikayat yeh thi ke "+t+", lekin repair mukammal hai aur ab normal chal raha hai","پرانی شکایت یہ تھی کہ "+t+"، لیکن مرمت مکمل ہو گئی ہے اور اب سب ٹھیک ہے","An old report stated that "+t+", but the repair was completed and the issue is no longer present"][l];
const unsure=(t:string,l:number)=>["Pata nahi sach mein "+t+" ya sirf afwah hai, confirm nahi kar sakta","پتہ نہیں واقعی "+t+" یا صرف افواہ ہے، تصدیق نہیں کر سکتا","I cannot confirm whether "+t+" or whether this is only an unverified report"][l];
const prefix:P=["Bhai, pehlay bhi office se raabta kiya tha. ","جناب، پہلے بھی دفتر سے رابطہ کیا تھا۔ ","We contacted the office before and still need assistance. "];
const languages=["roman_urdu","urdu","english"] as const;
export function buildFinalChallenge(){
 const rows:Scenario[]=[],seen=new Set<string>();
 const kinds=["single","dual","causal","causal_independent","negated","resolved","mandatory_review","context"] as const;
 function emit(baseId:string,li:number,bucket:string,units:Unit[],variant?:Scenario["pair"]){
  const text=units.map(u=>u.text).join(" "),key=canonicalKey(text);
  if(seen.has(key))throw Error("duplicate final challenge "+baseId);seen.add(key);
  const s:Scenario={id:baseId,partition:"evaluation",language:languages[li],bucket,units,text,expected:routeGraph(units),pair:variant};rows.push(s);return s;
 }
 for(let j=0;j<300;j++){
  const li=j%3,k=Math.floor(j/3)%kinds.length,bucket=kinds[k],a=deck[(Math.floor(j/3)*7+li*11)%deck.length];
  const choices=deck.filter(f=>f.d!==a.d),b=choices[(j*13+7)%choices.length];
  const third=deck.filter(f=>f.d!==a.d&&f.d!==b.d),c=third[(j*17+3)%third.length];
  let n=0;const issue=(f:F,role:Issue["role"]):Issue=>({id:"i"+n++,dept:f.d,role,family:"v5-final-"+f.id});
  const active=(f:F):Unit=>({text:f.t[li],issues:[issue(f,"active")]});
  const units:Unit[]=[active(a)];
  if(bucket==="dual"||bucket==="causal_independent")units.push(active(b));
  if(bucket==="causal"||bucket==="causal_independent"){
   const ef=effect[a.d];units[0].text+=", "+ef.t[li];units[0].issues.push({id:"i"+n++,dept:ef.d,role:"consequence",family:"v5-final-effect-"+a.d,parent:units[0].issues[0].id});
  }
  if(bucket==="negated")units.unshift({text:deny(b.t[li],li),issues:[issue(b,"denied")]});
  if(bucket==="resolved")units.unshift({text:done(b.t[li],li),issues:[issue(b,"resolved")]});
  if(bucket==="mandatory_review"){if(j%2)units.push(active(b),active(c));else units.push({text:unsure(b.t[li],li),issues:[issue(b,"uncertain")]});}
  if(bucket==="context"){
   const location:Record<Dept,P>={kelectric:["bijli ke pole ke paas","بجلی کے کھمبے کے پاس","near the electricity pole"],kmc:["public road ke kinare","عوامی سڑک کے کنارے","beside the public road"],kwsc:["water tank ke paas","پانی کی ٹنکی کے پاس","near the municipal water tank"],ssgc:["gas meter ke paas","گیس میٹر کے پاس","near the gas meter"],sswmb:["kachra container ke paas","کچرے کے کنٹینر کے پاس","near the refuse container"],sbca:["imarat ke saamne","عمارت کے سامنے","outside the building"]};
   units[0].text=location[b.d][li]+", "+units[0].text;units[0].issues.unshift(issue(b,"context"));
  }
  const duration=li===0?j+2+" ghantay se. ":li===1?j+2+" گھنٹے سے۔ ":j+2+" hours since first notice. ";
  units[0].text=duration+lead[li]+units[0].text;
  for(let i=0;i<units.length-1;i++)units[i].text+=sep[li].trimEnd();
  units.at(-1)!.text+=li===1?"۔":".";
  const id="v5-final-"+j,base=emit(id,li,bucket,units);
  const stable=structuredClone(units);stable[0].text=prefix[li]+stable[0].text;
  emit(id+"-stable",li,bucket,stable,{baseId:id,relation:"invariant"});
  const change=structuredClone(units);
  if(base.expected!=="defer"){
   const next=deck.find(f=>!base.expected.includes(f.d))!;
   change.at(-1)!.text+=sep[li].trimEnd();
   change.push({text:next.t[li]+(li===1?"۔":"."),issues:[{id:"extra",dept:next.d,role:"active",family:"v5-final-"+next.id}]});
   emit(id+"-changed",li,bucket,change,{baseId:id,relation:"changed"});
  }else{
   // Uncertainty or >2 distinct owners is preserved by irrelevant framing.
   change[0].text=(li===0?"Meherbani karain. ":li===1?"براہ کرم۔ ":"Please assist. ")+change[0].text;
   emit(id+"-changed",li,bucket,change,{baseId:id,relation:"invariant"});
  }
 }
 return rows;
}
if(import.meta.main){
 const rows=buildFinalChallenge();console.log(JSON.stringify({scope:"same-author frozen synthetic semantic graphs; not human validation",rows:rows.length,base:300,hash:await sha256(JSON.stringify(rows))}));
}
