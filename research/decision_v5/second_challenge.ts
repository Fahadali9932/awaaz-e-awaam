/** Separate pre-scoring, hand-authored synthetic complaints.
 * No inference imports. Labels describe intended scenarios, not real-world gold.
 * Each base is independently worded; variants are correlated, reported separately.
 */
import {canonicalKey,sha256,type Dept} from "../decision_phase_b/contracts.ts";
type Expected=Dept[]|"defer";
type Row={id:string,text:string,language:string,bucket:string,expected:Expected,baseId?:string};
const cases:Array<[string,string,Expected,string]>=[
["roman_urdu","single",["kelectric"],"Hamare block ka feeder har aadhe ghante baad trip kar jata hai, fridge bhi band ho jate hain."],
["roman_urdu","single",["kwsc"],"Nal se peene ka pani itna ganda aa raha hai ke istemal nahi kar sakte."],
["roman_urdu","single",["kmc"],"School ke bahar pedestrian crossing ka signal kharab hai, is ki marammat karain."],
["roman_urdu","single",["ssgc"],"Sui gas ka pressure zero ho gaya hai, meter check karwaya jaye."],
["roman_urdu","single",["sswmb"],"Mohallay ke waste containers teen roz se overflow kar rahe hain."],
["roman_urdu","single",["sbca"],"Builder manzoor shuda plan ke baghair mazeed manzil bana raha hai."],
["roman_urdu","dual",["kelectric","kwsc"],"Pani ki main pipe phat gai hai. Is ke ilawa transformer se dhuwan uth raha hai."],
["roman_urdu","dual",["kmc","sswmb"],"Footpath ki tiles toot gai hain aur doosri taraf kachray ka dher nahi uthaya gaya."],
["roman_urdu","dual",["sbca","ssgc"],"Gas regulator se leak ho raha hai; alag masla yeh hai ke sealed building mein tameer dobara shuru ho gai hai."],
["roman_urdu","causal",["kwsc"],"Gutter block hone se road par pani jama ho raha hai, road ki satah kharab nahi."],
["roman_urdu","causal",["kelectric"],"Pani ki motor nahi chal rahi kyun ke transformer kharab hai."],
["roman_urdu","causal_independent",["kwsc","sswmb"],"Sewer choke hai is liye gali mein ganda pani hai. Is se alag kachra gaari bhi nahi aayi."],
["roman_urdu","negated",["kmc"],"Gas ki koi shikayat nahi hai. Asal masla public bridge ka railing tootna hai."],
["roman_urdu","resolved",["ssgc"],"Pehle bijli ka masla tha, ab theek ho gaya hai. Lekin gas ki supply band hai."],
["roman_urdu","context",["sswmb"],"Bijli ke pole ke paas dead animal para hai, usay uthaya jaye."],
["roman_urdu","context",["sbca"],"Road ke kinare building ki balcony girne wali hai."],
["roman_urdu","review","defer","Pani ki supply band hai. Gas leak hai. Alag se street lamp bhi kharab hai."],
["roman_urdu","review","defer","Shayad transformer jal gaya hai ya meter kharab hai, confirm nahi kar saka."],
["roman_urdu","review","defer","Pehle sewer kharab tha. Ab bhi hai ya nahi, mujhe maloom nahi."],
["roman_urdu","review","defer","Please meri private internet company ka router replace karwa dein."],
["roman_urdu","review","defer","Kachra utha liya gaya hai, ab sab theek hai."],
["roman_urdu","dual",["kelectric","ssgc"],"Bijli aur gas dono band hain, dono ki shikayat darj karain."],
["roman_urdu","single",["kmc"],"Municipal park mein jhoolay ka metal frame toot gaya hai."],
["roman_urdu","causal",["ssgc"],"Gas ke chulhay ki lo bujh jati hai kyun ke gas pressure kam hai."],
["urdu","single",["kelectric"],"علاقے کی بجلی کا فیوز خراب ہے اور بجلی بار بار بند ہوتی ہے۔"],
["urdu","single",["kwsc"],"پانی کے پائپ کا جوڑ پھٹ گیا ہے، اسے مرمت کریں۔"],
["urdu","single",["kmc"],"عوامی سڑک کے کنارے گڑھے بن گئے ہیں۔"],
["urdu","single",["ssgc"],"گیس کے میٹر سے گیس رس رہی ہے اور بو آ رہی ہے۔"],
["urdu","single",["sswmb"],"کوڑا دان بھرا ہوا ہے اور کچرا نہیں اٹھایا گیا۔"],
["urdu","single",["sbca"],"بلڈر بغیر اجازت ایک اور منزل بنا رہا ہے۔"],
["urdu","dual",["kelectric","sswmb"],"بجلی کا تار ٹوٹ گیا ہے۔ اس کے علاوہ کچرا منتقل کرنے والا عملہ نہیں آیا۔"],
["urdu","dual",["kmc","kwsc"],"پل کی ریلنگ خراب ہے۔ الگ سے سیوریج کا پائپ پھٹ گیا ہے۔"],
["urdu","dual",["sbca","ssgc"],"عمارت کی بنیاد میں دراڑ ہے۔ دوسرا مسئلہ گیس کا پریشر کم ہے۔"],
["urdu","causal",["kwsc"],"گٹر بند ہونے سے سڑک پر گندا پانی آ گیا ہے۔"],
["urdu","causal",["kelectric"],"فیڈر بند ہے جس کے نتیجے میں پانی کی موٹر نہیں چلتی۔"],
["urdu","causal_independent",["kmc","ssgc"],"سڑک کے گڑھے کی وجہ سے ٹریفک رکتی ہے۔ الگ سے گیس کا والو خراب ہے۔"],
["urdu","negated",["sbca"],"پانی کا کوئی مسئلہ نہیں ہے۔ اصل شکایت یہ ہے کہ عمارت میں غیر قانونی تعمیر ہو رہی ہے۔"],
["urdu","resolved",["kwsc"],"پہلے بجلی کا مسئلہ تھا مگر وہ اب ٹھیک ہو چکا ہے۔ اب پانی کی سپلائی بند ہے۔"],
["urdu","context",["sswmb"],"گیس میٹر کے پاس کوڑا دان بھر گیا ہے اور بدبو آ رہی ہے۔"],
["urdu","context",["kmc"],"عمارت کے سامنے فٹ پاتھ خراب ہے۔"],
["urdu","review","defer","گیس بند ہے۔ الگ سے بجلی بند ہے۔ اس کے علاوہ پانی بھی بند ہے۔"],
["urdu","review","defer","شاید گیس رس رہی ہے، تصدیق نہیں کر سکا۔"],
["urdu","review","defer","پرانی شکایت تھی کہ پانی بند تھا۔ اب مسئلہ حل ہو گیا ہے۔"],
["urdu","review","defer","پتہ نہیں کون سا ادارہ ذمہ دار ہے اور تفصیل بھی معلوم نہیں۔"],
["urdu","single",["sswmb"],"بازار کی صفائی کرنے والے نہیں آئے اور کوڑے کا ڈھیر جمع ہے۔"],
["urdu","single",["sbca"],"عمارت کی بالکونی میں دراڑ آ گئی ہے اور گرنے کا خطرہ ہے۔"],
["urdu","causal_independent",["kelectric","sswmb"],"بجلی کے فیڈر کی خرابی سے پانی کی موٹر بند ہے۔ الگ سے کوڑا نہیں اٹھایا گیا۔"],
["urdu","single",["kmc"],"سرکاری ٹریفک سگنل کی بتی خراب ہے۔"],
["english","single",["kelectric"],"The public distribution fuse has burned out and homes have lost electricity."],
["english","single",["kwsc"],"The drinking water at our taps is contaminated with sewage."],
["english","single",["kmc"],"A section of the public pedestrian crossing has broken away."],
["english","single",["ssgc"],"The gas meter connection is leaking and smells strongly."],
["english","single",["sswmb"],"The refuse collection crew has not arrived and bins are overflowing."],
["english","single",["sbca"],"The contractor is adding an unauthorized floor to a residential building."],
["english","dual",["kelectric","kmc"],"The traffic signal is malfunctioning. Independently, exposed utility wires are hanging low."],
["english","dual",["kwsc","sswmb"],"The water supply main has ruptured; a separate problem is that garbage has accumulated."],
["english","dual",["sbca","ssgc"],"A builder is cutting a structural beam. Quite separately, the gas regulator is faulty."],
["english","causal",["kwsc"],"The road is flooded because the sewer is blocked."],
["english","causal",["kelectric"],"The electric transformer has failed; consequently the water pump has stopped."],
["english","causal_independent",["kmc","sswmb"],"The public footpath is damaged, so pedestrians cannot pass. In addition, the waste collection service has stopped."],
["english","negated",["ssgc"],"There is no electricity fault. The actual complaint is a leaking gas pipe."],
["english","resolved",["sbca"],"The water leak has been fixed. Separately, unauthorized construction is continuing."],
["english","context",["kwsc"],"Near the public park, the water main is leaking."],
["english","context",["kmc"],"Outside the gas station, the municipal sidewalk is damaged."],
["english","review","defer","The water main has burst. Separately, the gas supply has stopped. In addition, the electrical feeder has failed."],
["english","review","defer","I cannot confirm whether the building is unsafe or the claim is just a rumor."],
["english","review","defer","The previously blocked sewer has been repaired and is now normal."],
["english","review","defer","The dispute is about rent and a private landlord."],
["english","single",["kmc"],"A stormwater drain grate is missing from the municipal footpath."],
["english","single",["kelectric"],"The transformer is losing insulating oil and its service has stopped."],
["english","causal_independent",["sbca","kwsc"],"Unauthorized construction has blocked the emergency exit. Separately, the water supply is contaminated."],
["english","negated",["sswmb"],"It is not true that the gas valve is leaking. The actual issue is the refuse container is full."],
];
export function buildSecond():Row[]{
 const rows:Row[]=[],seen=new Set<string>();
 for(const [i,[language,bucket,expected,text]] of cases.entries()){
  const id="v5-second-"+i,exp=expected==="defer"?expected:[...expected].sort() as Dept[];
  const prefix=language==="urdu"?"براہ کرم میری درخواست درج کریں۔ ":language==="roman_urdu"?"Janab meherbani karain. ":"Please register my complaint. ";
  for(const [suffix,body] of [["",text],["-stable",prefix+text]]){
   const key=canonicalKey(body);if(seen.has(key))throw Error("duplicate oracle text");seen.add(key);
   rows.push({id:id+suffix,text:body,language,bucket,expected:exp,...(suffix?{baseId:id}:{})});
  }
 }
 return rows;
}
if(import.meta.main){const rows=buildSecond();console.log(JSON.stringify({rows:rows.length,base:cases.length,hash:await sha256(JSON.stringify(rows))}));}
