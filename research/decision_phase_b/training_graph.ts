/** Training and calibration scenarios: semantic graph before rendering. No classifier imports. */
import {DEPTS,type Dept,type Issue,type Role,type Unit,type Scenario,routeGraph,canonicalKey} from "./contracts.ts";
type Phrase=[string,string,string];
type Family={id:string;dept:Dept;phrase:Phrase};
const train:Family[]=[
 {id:"t-power-feed",dept:"kelectric",phrase:["feeder trip kar raha hai","فیڈر بار بار ٹرپ ہو رہا ہے","the electricity feeder keeps tripping"]},
 {id:"t-power-wire",dept:"kelectric",phrase:["bijli ki taar toot kar latak rahi hai","بجلی کی تار ٹوٹ کر لٹک رہی ہے","an electrical cable is hanging loose"]},
 {id:"t-power-voltage",dept:"kelectric",phrase:["voltage bohat kam hai","وولٹیج بہت کم ہے","the voltage is abnormally low"]},
 {id:"t-road-pothole",dept:"kmc",phrase:["sarak par gaddhe ban gaye hain","سڑک پر گڑھے پڑ گئے ہیں","the road has deep potholes"]},
 {id:"t-road-footpath",dept:"kmc",phrase:["footpath ki tiles toot gayi hain","فٹ پاتھ کی ٹائلیں ٹوٹ گئی ہیں","the sidewalk tiles are broken"]},
 {id:"t-road-lamp",dept:"kmc",phrase:["street light band hai","گلی کی سرکاری بتی بند ہے","the street lamp is out"]},
 {id:"t-water-supply",dept:"kwsc",phrase:["nal mein pani nahi aa raha","نل میں پانی نہیں آ رہا","the municipal water supply has stopped"]},
 {id:"t-water-sewer",dept:"kwsc",phrase:["gutter overflow ho raha hai","گٹر ابل رہا ہے","the sewer is overflowing"]},
 {id:"t-water-main",dept:"kwsc",phrase:["pani ki pipeline phat gayi hai","پانی کی پائپ لائن پھٹ گئی ہے","a water main has burst"]},
 {id:"t-gas-leak",dept:"ssgc",phrase:["gas ki pipeline se gas leak ho rahi hai","گیس کی پائپ لائن سے گیس نکل رہی ہے","the gas pipeline is leaking"]},
 {id:"t-gas-supply",dept:"ssgc",phrase:["chulhe mein gas nahi aa rahi","چولہے میں گیس نہیں آ رہی","the cooking gas supply has stopped"]},
 {id:"t-gas-pressure",dept:"ssgc",phrase:["gas ka pressure kam hai","گیس کا پریشر کم ہے","gas pressure is low"]},
 {id:"t-waste-bin",dept:"sswmb",phrase:["kachra kundi bhar gayi hai","کوڑا دان بھر گیا ہے","the garbage bin is overflowing"]},
 {id:"t-waste-pickup",dept:"sswmb",phrase:["kachra uthane wali gaari nahi aayi","کچرا اٹھانے والی گاڑی نہیں آئی","the waste collection truck has not arrived"]},
 {id:"t-waste-pile",dept:"sswmb",phrase:["kachray ka dher jama hai","کچرے کا ڈھیر لگا ہے","garbage has piled up"]},
 {id:"t-building-floor",dept:"sbca",phrase:["bina ijazat extra manzil ban rahi hai","بغیر اجازت اضافی منزل بن رہی ہے","an unauthorized floor is being built"]},
 {id:"t-building-crack",dept:"sbca",phrase:["imarat ki deewar mein daraar hai","عمارت کی دیوار میں دراڑ ہے","the building wall has a large crack"]},
 {id:"t-building-risk",dept:"sbca",phrase:["imarat girne wali hai","عمارت گرنے والی ہے","the building is at risk of collapse"]},
];
const calibration:Family[]=[
 {id:"c-electric-meter",dept:"kelectric",phrase:["electric meter ki reading ghalat hai","بجلی کے میٹر کی ریڈنگ غلط ہے","the electric meter reading is incorrect"]},
 {id:"c-municipal-signal",dept:"kmc",phrase:["traffic signal ka timer kharab hai","ٹریفک سگنل خراب ہے","the traffic signal is malfunctioning"]},
 {id:"c-water-cover",dept:"kwsc",phrase:["manhole ka dhakkan missing hai","مین ہول کا ڈھکن غائب ہے","the manhole cover is missing"]},
 {id:"c-gas-regulator",dept:"ssgc",phrase:["gas regulator kharab hai","گیس ریگولیٹر خراب ہے","the gas regulator has failed"]},
 {id:"c-waste-carcass",dept:"sswmb",phrase:["mara hua janwar uthaya nahi gaya","مرا ہوا جانور نہیں اٹھایا گیا","a dead animal has not been removed"]},
 {id:"c-building-plans",dept:"sbca",phrase:["building approved naqshay ke baghair ban rahi hai","منظور شدہ نقشے کے بغیر تعمیر ہو رہی ہے","construction lacks approved plans"]},
];
const landmark:Record<Dept,Phrase>={
 kelectric:["bijli ke khambay ke paas","بجلی کے کھمبے کے پاس","beside the electricity pole"],
 kmc:["sarak ke kinare","سڑک کے کنارے","beside the road"],
 kwsc:["manhole ke paas","مین ہول کے پاس","near the manhole"],
 sbca:["imarat ke saamne","عمارت کے سامنے","in front of the building"],
 ssgc:["gas meter ke qareeb","گیس میٹر کے قریب","near the gas meter"],
 sswmb:["kachra kundi ke paas","کوڑا دان کے پاس","near the garbage bin"],
};
const wrappers:Record<Exclude<Role,"context"|"consequence">,((p:string)=>string)[][]>={
 active:[[p=>p,p=>p],[p=>p,p=>p],[p=>p,p=>p]],
 denied:[[p=>"ye baat ghalat hai ke "+p,p=>"is shikayat ki tasdeeq nahi: "+p],[p=>"یہ بات درست نہیں کہ "+p,p=>"یہ شکایت غلط ہے کہ "+p],[p=>"it is not true that "+p,p=>"there is no current fault: "+p]],
 resolved:[[p=>"pehle "+p+" magar woh ab theek ho chuka hai",p=>"purani shikayat thi ke "+p+" ab hal ho gaya hai"],[p=>"پہلے یہ مسئلہ تھا کہ "+p+" مگر وہ اب ٹھیک ہو چکا ہے",p=>"پرانی شکایت تھی کہ "+p+" اب مسئلہ حل ہو گیا ہے"],[p=>"previously "+p+" but that issue has now been fixed",p=>"the earlier complaint was "+p+"; it has been resolved"]],
 uncertain:[[p=>"shayad "+p+" confirm nahi",p=>"pata nahi ab bhi "+p+" ya nahi"],[p=>"شاید "+p+" یقین نہیں",p=>"پتہ نہیں "+p+" یا نہیں"],[p=>"maybe "+p+" but I cannot confirm",p=>"I do not know whether "+p+" or not"]],
};
const consequences:Record<Dept,{dept:Dept;phrase:Phrase}> ={
 kelectric:{dept:"kwsc",phrase:["is wajah se pani ki motor band hai","اس وجہ سے پانی کی موٹر نہیں چلتی","as a result the water pump stopped"]},
 kwsc:{dept:"kmc",phrase:["is wajah se sarak par pani hai","اس وجہ سے سڑک پر پانی ہے","as a result water has spread across the road"]},
 kmc:{dept:"sswmb",phrase:["is wajah se kachray ki gaari nahi guzarti","اس وجہ سے کچرے کی گاڑی نہیں گزر سکتی","as a result the garbage truck cannot pass"]},
 ssgc:{dept:"kmc",phrase:["is wajah se sarak par logon ka guzarna mushkil hai","اس وجہ سے سڑک پر چلنا مشکل ہے","as a result pedestrians avoid the road"]},
 sswmb:{dept:"kmc",phrase:["is wajah se footpath par chalna mushkil hai","اس وجہ سے فٹ پاتھ پر چلنا مشکل ہے","as a result the sidewalk is hard to use"]},
 sbca:{dept:"kmc",phrase:["is wajah se footpath band hai","اس وجہ سے فٹ پاتھ بند ہے","as a result the sidewalk is blocked"]},
};
export function rng(seed:number){let s=seed>>>0;return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296;};}
export function buildTraining(partition:"train"|"calibration",n:number,seed:number):Scenario[]{
 const random=rng(seed),pool=partition==="train"?train:calibration,rows:Scenario[]=[],seen=new Set<string>();
 const pick=<T,>(xs:readonly T[])=>xs[Math.floor(random()*xs.length)];
 const buckets=["single","dual","negated","resolved","context","causal","causal_independent","mandatory_review"];
 const languages=["roman_urdu","urdu","english"] as const;
 const sep=[". Alag se ","۔ اس کے علاوہ ",". Separately, "];
 const pre=[["Janab, ","Bhai, ","Please, ",""],["جناب، ","براہ کرم، ","",""],["Please, ","For attention: ","I am reporting this: ",""]];
 const duration=[["din se","haftay se"],["دن سے","ہفتے سے"],["days","weeks"]];
 let attempts=0;
 while(rows.length<n){
  if(++attempts>n*100)throw Error("training generation exhausted");
  const li=rows.length%3,bucket=buckets[Math.floor(rows.length/3)%buckets.length],idx=rows.length;
  const a=pick(pool),b=pick(pool.filter(x=>x.dept!==a.dept)),c=pick(pool.filter(x=>x.dept!==a.dept&&x.dept!==b.dept));
  let issueN=0;
  const issue=(f:Family,role:Role):Issue=>({id:"i"+issueN++,dept:f.dept,role,family:f.id});
  const active=(f:Family):Unit=>({text:f.phrase[li],issues:[issue(f,"active")]});
  const u:Unit[]=[active(a)];
  if(bucket==="dual"||bucket==="causal_independent")u.push(active(b));
  if(bucket==="negated"||bucket==="resolved")u.unshift({text:pick(wrappers[bucket==="negated"?"denied":"resolved"][li])(b.phrase[li]),issues:[issue(b,bucket==="negated"?"denied":"resolved")]});
  if(bucket==="context"){u[0].text=landmark[b.dept][li]+", "+u[0].text;u[0].issues.unshift(issue(b,"context"));}
  if(bucket==="causal"||bucket==="causal_independent"){
   const effect=consequences[a.dept];u[0].text+=" "+effect.phrase[li];u[0].issues.push({id:"i"+issueN++,dept:effect.dept,role:"consequence",family:partition+"-effect-"+a.dept,parent:u[0].issues[0].id});
  }
  if(bucket==="mandatory_review"){
   if(random()<.5){u.push(active(b),active(c));}
   else u.push({text:pick(wrappers.uncertain[li])(b.phrase[li]),issues:[issue(b,"uncertain")]});
  }
  // Timing metadata and harmless style variations make exact text unique;
  // they do not claim to introduce independent semantic families.
  u[0].text=pick(pre[li])+Math.floor(random()*45+1)+" "+pick(duration[li])+" "+u[0].text;
  for(let j=0;j<u.length-1;j++)u[j].text+=sep[li].trimEnd();
  u[u.length-1].text+=".";
  const text=u.map(x=>x.text).join(" "),key=canonicalKey(text);
  if(seen.has(key))continue;seen.add(key);
  rows.push({id:partition+"-"+idx,partition,language:languages[li],bucket,units:u,text,expected:routeGraph(u)});
 }
 return rows;
}
