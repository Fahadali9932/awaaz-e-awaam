import {auditDataset} from '../gate.mjs';
import {auditNarratives} from '../run011/narratives.mjs';
import crypto from 'node:crypto';
const D=['kelectric','kmc','kwsc','sbca','ssgc','sswmb'];
// Split-separated scenario realizations; no real personal details.
const banks={
 train:{
 kelectric:['bijli ka feeder trip ho kar band para hai','electric meter se chingari nikal rahi hai','hamare phase par supply bilkul nahi hai','transformer se oil ris raha hai','khambay ki live taar latak rahi hai','voltage girne se appliances band ho jate hain'],
 kmc:['public sadak ki satah toot kar gaddha ban gai','sarkari street light kayi din se bujhi hai','footpath ki tiles nikal kar rasta kharab ho gaya','barish ke liye municipal nala mitti se bhar gaya','flyover ki railing ukhar chuki hai','public road ka asphalt dhans gaya hai'],
 kwsc:['water board ki supply mein pani nahi milta','sewer chamber se kala pani nikal raha hai','main pipeline phat gai hai','nal ka peenay wala pani ganda aa raha hai','manhole ka dhakkan toot ke andar gira hai','municipal supply ka pressure zero hai'],
 sbca:['baghair manzoori imarat par manzil bana rahe hain','building ki beam se concrete toot raha hai','approved parking mein illegal room banaya gaya','load bearing deewar mein gehri daraar hai','seal ke bawajood construction jaari hai','naqshay se bahar balcony extend ki ja rahi hai'],
 ssgc:['sui gas ka pressure itna kam hai chulha nahi jalta','gas meter ka joint leak kar raha hai','poori gali mein gas band pari hai','gas supply regulator se hiss ki awaz aati hai','zameen mein gas pipe kat gaya hai','meter ke paas gas ki boo aati hai'],
 sswmb:['kachra uthany wali gari nahi aati','public dustbin se koora bikhar raha hai','municipal sweeper lane mein nahi ata','kachray ka dhair jalaya ja raha hai','murda janwar ko safai staff nahi utha raha','garbage bags raste ke kinare sar rahe hain']},
 validation:{
 kelectric:['electric distribution box jal kar khatam ho gaya','batti maghrib ke baad se gayab hai','utility power cable ki insulation toot gai hai'],
 kmc:['municipal crossing ki pakki eentain ukhar gai hain','public raste ke mor par gehra garha hai','sarkari lamp ki wiring repair nahi hui'],
 kwsc:['public water main ka coupling khul gaya hai','sewage inspection pit se pani ubal raha hai','municipal nal mein pani ke bajaye hawa ati hai'],
 sbca:['gair qanooni commercial shed parking par uthaya ja raha hai','imarat ka pillar jhuk raha hai','approved boundary ke aagay structure khara hai'],
 ssgc:['gas ka zair zameen joint ris raha hai','nashta banane ke waqt gas ka dabaao nahi milta','sui gas ke valve se tez boo ati hai'],
 sswmb:['municipal refuse container overflow kar raha hai','sanitation truck pickup ke liye nahi pohancha','waste collection point se gandagi phel rahi hai']},
 regression:{
 kelectric:['k electric junction box ki wiring jal gai hai','supply mein aik phase ghayab rehta hai','pole ke insulator se spark uth raha hai'],
 kmc:['service road ka kinara zameen mein baith gaya','public paidal crossing ka slab toot gaya','street lamp ke bulb ki tabdeeli nahi hui'],
 kwsc:['water distribution valve se risao ruk nahi raha','sewer line ka malba ulta aa raha hai','saaf pani mein siyah zarraat mil rahe hain'],
 sbca:['building ki balcony manzoor design se bahar nikal di','imarat ki bunyadi deewar phat rahi hai','warehouse par gair manzoor residential portion ban raha hai'],
 ssgc:['sui gas service pipe se gas ki smell nikalti hai','pressure control device kharab para hai','gas ki lau foran bujh jati hai dabaao nahi'],
 sswmb:['refuse pickup contractor bags chhor kar chala jata hai','gali mein rotten waste jama hota ja raha hai','dumping container ke bahar kooda pahaarr ban gaya hai']}
};
const voices={
 train:[['mera naam Rameez hai namoona block X ki rehne wali gali se likh raha hun','government ka nizam bakwas hai tax lete ho aur sunte nahi','meri duty aur ghar dono mutasir ho rahe hain ab aur chakkar mat lagwao'],['salam main Areeba hun farzi sector N mein kiraye par hun','bhai kya ghatiya service hai afsar so rahe hain','meri report ko seriously lo sirf tasalli nahi chahiye'],['hello jee demo colony K se meri darkhwast hai','beghairat system hai awam ko kis haal mein chhor dia','bachon aur buzurgon ko bhi mushkil hai meherbani kar ke action lo']],
 validation:[['main Maham hun misali lane V ka resident hun','sarkar ke paas awam ka waqt hi nahi','roz kaam se chutti lena mere bas mein nahi ab kuch karen'],['meri dukan fictitious block B mein hai naam Zain hai','tax lene wale itne sust kyun hain sharam karo','koi officer aa ke asal haal dekhe']],
 regression:[['assalam o alaikum naam Fariha hai sample township R se likh rahi hun','kis zaleel bandobast mein phansa diya sab hukumat ke log aankhen band karte hain','poore ghar walon ki routine kharab hai khuda ke liye hal karo'],['bhai naam Hadi hai invented street Z mein rehta hun','lanat hai sirf waade karte ho aur awam tang hai','itni martaba report bheji jawab se zyada kaam chahiye']]
};
const causal={
 train:[['kelectric','bijli ka main feeder band hai','kwsc','ghar ki private motor pani nahi bhar rahi'],['kwsc','sewer ka ganda pani bahar ubal raha hai','kmc','public road par pani jama hai'],['ssgc','gas ki supply band hai','kwsc','gas se chalne wala private water heater band hai'],['sswmb','kachra ka dher jal raha hai','sbca','paas wali building mein dhuaan bhar raha hai']],
 validation:[['kelectric','area ki power supply ruki hui hai','kwsc','private pump se tanki nahi bhar sakte'],['kwsc','municipal water pipe se leak ho raha hai','kmc','pani se footpath geela rehta hai']],
 regression:[['kelectric','electric feeder se roshni nahi mil rahi','kwsc','pani wali ghar ki motor nahi chalti'],['kwsc','sewage chamber se pani nikalta rehta hai','kmc','us se public road par traffic rukta hai']]
};
const uncertain={train:['suna hai gas ya bijli ka masla hai mujhe yaqeen nahi','pata nahi pani ki public supply band hai ya meri motor kharab hai','private kiraye ka jhagra hai malik paisay nahi de raha'],validation:['kis utility ki kharabi hai kisi ne tasdeeq nahi ki','mera personal salary ka issue employer se hai'],regression:['padosi bol rahe hain sewer ya private pipe ka issue mujhe ilm nahi','private online seller ne mera refund nahi diya']};
const contextMentions={kelectric:'electric pole ke qareeb',kmc:'public road ke mor par',kwsc:'water board ke office ke paas',sbca:'building ke samne',ssgc:'gas office wali gali mein',sswmb:'kachra collection point ke nazdeek'};
const fault=(department,text,status='affirmed')=>({department,text,status});
const ctx=text=>fault(null,text,'context');
const norm=t=>t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
const history=(s,v)=>v%2?fault(s.department,'pehle '+s.text+' lekin ab woh masla mukammal hal ho chuka hai','resolved'):fault(s.department,'yeh khabar ghalat hai ke '+s.text+' asal mein aisa koi masla nahi','negated');
export function buildSemantic(){
 const rows=[],seen=new Set();let id=0;
 function add(split,family,category,parts,style,links=[]){
  const v=voices[split][style%voices[split].length],mode=style%6,noise=mode===0?[]:mode===1?[ctx(v[0]),ctx(v[1])]:mode===2?[ctx(v[1])]:[ctx(v[0]),ctx(v[1]),ctx(v[2])];
  let ordered=mode===0?parts:mode===1?[noise[0],...parts,noise[1]]:mode===2?[...parts,noise[0]]:mode===3?[noise[0],parts[0],noise[1],...parts.slice(1),noise[2]]:mode===4?[noise[0],noise[1],...parts,noise[2]]:[noise[1],...parts,noise[0],noise[2]];
  const sep=style%3===0?' ':style%3===1?' aur ':'. ';
  let text='',spans=[],map=new Map();
  for(const p of ordered){
   if(text)text+=sep;
   let t=p.text;
   if(style%4===1)t=t.replace(/\bnahi\b/g,'nhi').replace(/\bbijli\b/g,'bijlee').replace(/\bpani\b/g,'paani');
   if(style%7===0)t=t.replace(/\bbohat\b/g,'bht').replace(/\bki wajah se\b/g,'ki waja se');
   const start=text.length;text+=t;
   const span={id:'f'+spans.length,department:p.department,status:p.status,text:t,start,end:text.length};
   spans.push(span);map.set(p,span.id);
  }
  const k=norm(text);if(seen.has(k))return false;seen.add(k);
  const active=spans.filter(s=>s.status==='affirmed'),expected=[...new Set(active.map(s=>s.department).filter(Boolean))].sort();
  const relations=links.map(([a,b,type])=>({from:map.get(a),to:map.get(b),type}));
  for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++)relations.push({from:active[i].id,to:active[j].id,type:active[i].department===active[j].department?'same_department':'independent'});
  rows.push({id:'s16-'+id++,split,family:'s16-'+split+'-'+family,category,text,expected,needs_review:expected.length===0||expected.length>2||spans.some(s=>s.status==='uncertain'),provenance:'ai-authored',spans,relations,format:/[.!?;,\n]/.test(text)?'punctuated':'unpunctuated'});
  return true;
 }
 for(const split of ['train','validation','regression']){
  const b=banks[split],n=b[D[0]].length;
  for(let d=0;d<6;d++)for(let k=0;k<n;k++){
   const p=fault(D[d],b[D[d]][k]);
   for(let v=0;v<3;v++)add(split,'single-'+d+'-'+k,'single',[p,ctx(contextMentions[D[(d+k+1)%6]])],d+k+v);
   if(k+1<n)add(split,'same-'+d+'-'+k,'same_department',[p,fault(D[d],b[D[d]][k+1])],d+k+3);
  }
  for(let d=0;d<6;d++)for(let e=d+1;e<6;e++)for(let k=0;k<n;k++){
   const p=fault(D[d],b[D[d]][k]),q=fault(D[e],b[D[e]][(d+e+k)%n]),f='contrast-'+d+'-'+e+'-'+k;
   add(split,f,'dual',[p,q],k+d+e);
   add(split,f,'dual',[q,p],k+d+e+1);
   add(split,f,'negated',[p,history(q,0)],k+d+e+2);
   add(split,f,'resolved',[history(p,1),q],k+d+e+3);
  }
  for(let a=0;a<6;a++)for(let bidx=a+1;bidx<6;bidx++)for(let c=bidx+1;c<6;c++)for(let v=0;v<2;v++)add(split,'triple-'+a+'-'+bidx+'-'+c,'triple',[fault(D[a],b[D[a]][v%n]),fault(D[bidx],b[D[bidx]][(a+v)%n]),fault(D[c],b[D[c]][(bidx+v)%n])],a+bidx+c+v);
  for(const [i,[d,t,e,u]] of causal[split].entries())for(let v=0;v<6;v++){
   const root=fault(d,t),effect=fault(e,'isi ki wajah se '+u,'consequence');
   const rev=fault(e,u+' kyun ke','consequence');
   const f='causal-'+i;
   add(split,f,'causal',[root,effect],v+i,[[root,effect,'causes_consequence']]);
   add(split,f,'causal_reverse',[rev,root],v+i+1,[[root,rev,'causes_consequence']]);
   const third=D.find(x=>x!==d&&x!==e),other=fault(third,b[third][v%n]);
   add(split,f,'causal_plus_independent',[root,effect,other],v+i+2,[[root,effect,'causes_consequence']]);
  }
  for(const [i,t] of uncertain[split].entries())for(let v=0;v<6;v++){
   const outside=/private|personal/.test(t)&&!/pipe|motor/.test(t);
   add(split,'review-'+i,outside?'out_of_scope':'ambiguous',[fault(null,t,outside?'context':'uncertain')],v);
  }
 }
 const errors=auditDataset(rows).concat(auditNarratives(rows));if(errors.length)throw Error(JSON.stringify(errors.slice(0,20)));
 return {rows,manifest:{n:rows.length,hash:hash(JSON.stringify(rows)),provenance:'ai-authored',human_records:0}};
}
