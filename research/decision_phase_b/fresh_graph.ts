/**
 * New natural-language synthetic challenge authored after freezing the second
 * Phase B policy and training code at e99f9300a3bdd90df9b5ee16513ee64cd1f62295.
 * Never use this deck for fitting or threshold selection.
 */
import {type Dept,type Issue,type Role,type Scenario,type Unit,routeGraph,canonicalKey} from "./contracts.ts";
type L=Scenario["language"];
type R=[Dept,Role,number?];
type S=[L,string,string,R[]];
const A=(d:Dept):R=>[d,"active"],N=(d:Dept):R=>[d,"denied"],F=(d:Dept):R=>[d,"resolved"],C=(d:Dept):R=>[d,"context"],U=(d:Dept):R=>[d,"uncertain"],E=(d:Dept,parent:number):R=>[d,"consequence",parent];
const deck:S[]=[
 ["roman_urdu","single","Mohallay ki public electricity supply ka junction box baar baar short ho raha hai, current bhi aa raha hai.",[A("kelectric")]],
 ["urdu","single","بجلی کی تقسیم والی لائن کا ایک جوڑ جل گیا ہے اور وہاں سے دھواں نکل رہا ہے۔",[A("kelectric")]],
 ["english","single","The public electrical service drop has exposed live conductors; arrange a utility repair.",[A("kelectric")]],
 ["roman_urdu","single","Main road ke divider ka cement wala tukra apni jagah se nikal gaya hai, gaari us se takra rahi hai.",[A("kmc")]],
 ["urdu","single","عوامی پل کی سیڑھیاں ٹوٹ گئی ہیں اور پیدل گزرنا خطرناک ہے۔",[A("kmc")]],
 ["english","single","The municipal park's paved walkway has collapsed beside the entrance.",[A("kmc")]],
 ["roman_urdu","single","Public pani ki tanki ka outlet valve leak ho raha, sara pani zaya ho raha hai.",[A("kwsc")]],
 ["urdu","single","بلدیاتی پانی کے ذخیرے سے نکلنے والی پائپ لائن میں شگاف پڑ گیا ہے۔",[A("kwsc")]],
 ["english","single","The public sewage pumping station is failing and needs service.",[A("kwsc")]],
 ["roman_urdu","single","Ghar ke bahar gas ki supply wali service line se seeti ki awaz aur gas ki boo aa rahi hai.",[A("ssgc")]],
 ["urdu","single","گیس کی سپلائی لائن کے جوڑ سے گیس نکل رہی ہے، متعلقہ عملہ بھیجیں۔",[A("ssgc")]],
 ["english","single","The municipal natural-gas distribution service has a broken connection and leaking gas.",[A("ssgc")]],
 ["roman_urdu","single","Kachra uthane wali team ne gali ka sara waste khelne ki jagah par phenk diya, isay uthwao.",[A("sswmb")]],
 ["urdu","single","کوڑا اٹھانے والے عملے نے کچرا جمع نہیں کیا، پورا ڈھیر پڑا ہے۔",[A("sswmb")]],
 ["english","single","The refuse collection container has been left full for weeks and no pickup has taken place.",[A("sswmb")]],
 ["roman_urdu","single","Builder bina manzoori basement ko aur bara kar raha hai, naqsha pass nahi hua.",[A("sbca")]],
 ["urdu","single","عمارت کے بوجھ اٹھانے والے ستون ہٹائے جا رہے ہیں اور ساخت غیر محفوظ ہو گئی ہے۔",[A("sbca")]],
 ["english","single","An unapproved extension is being built beneath an existing residential building.",[A("sbca")]],
 ["roman_urdu","dual","Bijli ke service box mein fault hai. Saath hi dusre block mein pani ki supply wali line phat gayi hai; dono teams chahiye.",[A("kelectric"),A("kwsc")]],
 ["urdu","dual","سڑک کا ایک حصہ بیٹھ گیا ہے۔ اس سے الگ گیس کی لائن سے گیس نکل رہی ہے۔ دونوں کی مرمت درکار ہے۔",[A("kmc"),A("ssgc")]],
 ["english","dual","A public footbridge has damaged steps. Quite separately, refuse collection has missed the market for ten days.",[A("kmc"),A("sswmb")]],
 ["mixed","dual","Public water valve jam hai; independent complaint: builder bina approved plan basement bana raha hai.",[A("kwsc"),A("sbca")]],
 ["roman_urdu","causal","Sewer ki public line band hai, isi liye sarak par ganda pani aa gaya. Sarak tootne ki koi shikayat nahi, sewer saaf karain.",[A("kwsc"),E("kmc",0)]],
 ["urdu","causal","پانی کی موٹر اس لیے نہیں چل رہی کیونکہ بجلی کی تقسیم والی لائن خراب ہے۔ پانی کی لائن ٹھیک ہے۔",[A("kelectric"),E("kwsc",0)]],
 ["english","causal","The street is unusable because the public water main has burst; the pavement itself is intact. Repair the water main.",[A("kwsc"),E("kmc",0)]],
 ["mixed","causal_independent","Public feeder fault ki wajah se water pump ruk gaya. Unrelated: garbage truck market se waste nahi utha raha.",[A("kelectric"),E("kwsc",0),A("sswmb")]],
 ["roman_urdu","causal_independent","Gas service line phatne ki wajah se log rasta istemal nahi kar rahe. Do galliyan door footpath ki tiles bhi pehle se tooti hain.",[A("ssgc"),E("kmc",0),A("kmc")]],
 ["english","causal_independent","The blocked sewer caused water to cover the road. An unrelated fault is a burned electrical service junction on another street.",[A("kwsc"),E("kmc",0),A("kelectric")]],
 ["roman_urdu","negated","Mujhe gas ka masla nahi, gas bilkul theek chal rahi hai. Meri asal shikayat public footbridge ki tooti seedhiyan hain.",[N("ssgc"),A("kmc")]],
 ["urdu","negated","بجلی بند ہونے کی خبر غلط ہے، بجلی آ رہی ہے۔ اصل شکایت یہ ہے کہ پانی کی سپلائی بند ہے۔",[N("kelectric"),A("kwsc")]],
 ["english","negated","Do not send a road repair team: the road surface is fine. The actual fault is a leaking natural-gas service pipe.",[N("kmc"),A("ssgc")]],
 ["roman_urdu","resolved","Kal waste collection ka masla tha, aaj subah team sara kachra utha kar le gayi. Ab bijli ka junction box kharab hai.",[F("sswmb"),A("kelectric")]],
 ["urdu","resolved","پہلے پانی کی لائن خراب تھی مگر مرمت مکمل ہو گئی ہے۔ اب سڑک پر گڑھے ہیں۔",[F("kwsc"),A("kmc")]],
 ["english","resolved","The gas connection was repaired yesterday and is functioning normally. Please address the new fault in the public sewage pump.",[F("ssgc"),A("kwsc")]],
 ["roman_urdu","context","Transformer ke neeche municipal waste ka dher pada hai. Transformer bilkul sahi chal raha hai; waste uthana hai.",[C("kelectric"),A("sswmb")]],
 ["urdu","context","عمارت کے سامنے پانی کی پائپ لائن سے پانی نکل رہا ہے۔ عمارت کی کوئی شکایت نہیں ہے۔",[C("sbca"),A("kwsc")]],
 ["english","context","Near the gas meter, the municipal pavement has broken apart. There is no gas fault.",[C("ssgc"),A("kmc")]],
 ["mixed","mandatory_review","Pani ki pipeline leak hai. Gas line se boo bhi aa rahi hai. Alag se municipal park ka gate toot gaya hai.",[A("kwsc"),A("ssgc"),A("kmc")]],
 ["roman_urdu","mandatory_review","Log keh rahe hain bijli ke junction box ka fault theek ho gaya, mujhe yaqeen nahi. Pani ki public line abhi bhi leak kar rahi hai.",[U("kelectric"),A("kwsc")]],
 ["urdu","mandatory_review","پتہ نہیں گیس کی سپلائی کا مسئلہ ختم ہوا یا نہیں۔ اس کے علاوہ کوڑا نہیں اٹھایا گیا۔",[U("ssgc"),A("sswmb")]],
 ["english","mandatory_review","The resident cannot tell whether the fault is in the water supply or the electrical pump. The cause is not established.",[U("kwsc"),U("kelectric")]],
 ["roman_urdu","mandatory_review","Sarak par gaddhe hain aur aik aur kachray ka masla bhi batana hai lekin abhi uski tafseel maloom nahi.",[A("kmc"),U("sswmb")]],
 ["urdu","mandatory_review","میرے گھر کا انٹرنیٹ راؤٹر کام نہیں کر رہا، انٹرنیٹ کمپنی کو شکایت ہے۔",[]],
 ["english","mandatory_review","The complaint concerns a personal dispute over rent, not a municipal service.",[]],
 ["roman_urdu","dual","Gas ka meter ke paas public gas connection leak hai. Dusre mohallay mein building ki basement extension bina manzoori ban rahi hai.",[A("ssgc"),A("sbca")]],
 ["english","dual","The water supply reservoir outlet is leaking. Independently, the public refuse containers are overflowing.",[A("kwsc"),A("sswmb")]],
 ["urdu","causal_independent","بجلی کی لائن خراب ہونے سے پانی کی موٹر بند ہے۔ دوسری جگہ سڑک کی سطح ٹوٹ گئی ہے۔",[A("kelectric"),E("kwsc",0),A("kmc")]],
 ["english","mandatory_review","The public road has collapsed, a gas service line leaks, and an unauthorized building extension is underway; each is a separate complaint.",[A("kmc"),A("ssgc"),A("sbca")]],
];
export function buildFresh():Scenario[]{
 const rows:Scenario[]=[],seen=new Set<string>();
 for(let i=0;i<deck.length;i++){
  const [language,bucket,text,roles]=deck[i];
  const issues:Issue[]=roles.map(([dept,role,parent],j)=>({id:"s"+j,dept,role,family:"fresh-"+i+"-"+j,...(parent===undefined?{}:{parent:"s"+parent})}));
  const id="fresh-"+i,units:Unit[]=[{text,issues}],expected=routeGraph(units);
  const base:Scenario={id,partition:"evaluation",language,bucket,text,units,expected};
  const prefix=language==="urdu"?"براہ کرم اس گزارش پر توجہ دیں۔ ":language==="english"?"We have been trying to get a response. ":"Janab, meri guzarish sunain. ";
  const secondText=prefix+text;
  const pair:Scenario={...base,id:id+"-pair",text:secondText,units:[{text:secondText,issues:structuredClone(issues)}],pair:{baseId:id,relation:"invariant"}};
  for(const s of [base,pair]){const k=canonicalKey(s.text);if(seen.has(k))throw Error("duplicate fresh case");seen.add(k);rows.push(s);}
 }
 return rows;
}
