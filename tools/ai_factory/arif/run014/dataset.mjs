// New AI-authored scenario banks; different fault realizations and voices per split.
// Fictional personal identifiers only, no actual civic complaint records.
import {auditDataset} from '../gate.mjs';
const ds=['kelectric','kmc','kwsc','sbca','ssgc','sswmb'];
const bank={
 train:{
 kelectric:['hamaray phase ka fuse baar baar urr jata hai','substation se ane wali supply mein voltage upar neeche ho raha hai','meter ka display mar gaya aur connection bhi band hai','electric wire hawa mein spark maar rahi hai','bijlee ka feeder roz dopahar ko trip hota hai','service cable se current gate tak aa raha hai','poora block load shedding ke baad bhi andhere mein hai','pole par transformer ka oil nikal raha hai'],
 kmc:['public gali ka nala barish ke pani ke liye bana tha ab mitti se bhar gaya hai','municipal footpath ka kona toot ke gir gaya hai','sarak ke mor par khadda itna bara hai rickshaw phans jata hai','traffic signal ka public pole kaam nahi kar raha','municipal streetlight ki wiring kharab hai','public flyover ki joint plate uchhal rahi hai','road par drainage ki jali ki jagah khula gaddha hai','public park ka rasta toot kar khatarnak ho gaya'],
 kwsc:['nal kholte hi peenay ke pani mein keere nikalte hain','sewage ka flow ulta ho kar bathroom mein aa raha hai','water board ka pressure zero hai gharon mein supply nahi pahunchti','main distribution pipe se pani ki dhaar nikalti rehti hai','gutter ka cover gayab hai bachay gir sakte hain','sewer pump station jam ho gaya hai','public nal se badbu wala pani mil raha hai','pani ki main line mein sewage mix ho rahi hai'],
 sbca:['neechay parking approved thi wahan dukanein khari kar di hain','makaan ke upar baghair ijazat extra floor banaya ja raha hai','building ki retaining wall bahar ki taraf sarak rahi hai','construction mein beam ka concrete phat kar gir raha hai','approved setback ke andar naya structure uthaya ja raha hai','seal lagi property mein raat ko dobara tameer hoti hai','building ki seedhi ka slab dheela ho kar latak raha hai','naqshe mein rasta tha us par kamra bana diya hai'],
 ssgc:['gas ki lau peeli ho kar foran bujh jati hai pressure bohat kam hai','zameen mein sui gas ke pipe se risne ki boo aa rahi hai','gas meter ka valve atak gaya chulha nahi jalta','gas ki underground supply line khudai mein kat gayi','poori gali mein gas teen waqt se gayab hai','gas regulator ke joint par hiss ki awaz aa rahi hai','sui gas supply raat ko bilkul zero ho jati hai','meter connection se gas zaya ho rahi hai'],
 sswmb:['kooda le jane wali municipal gaari hamara block chhor deti hai','public bin se plastik aur khana bahar bikhar raha hai','safai staff ne murda billi ko uthaya hi nahi','kachray ke pile ko school ki boundary ke paas jalate hain','garbage transfer point ke paas gharo ka waste jama hai','sweeper hafton se lane mein nahi aya','waste trolley se sara koora raste mein gir gaya','bazaar band hone ke baad kachra subah tak nahi uthta']
 },
 validation:{
 kelectric:['bijli ki supply roz maghrib par chali jati hai aur raat tak nahi laut ti','electric junction box se taar jalne ki badbu aa rahi hai','k electric ke pole ki live cable neeche jhool rahi hai'],
 kmc:['municipal road ka manzar aisa hai jagah jagah asphalt alag ho gaya','public walkway ke cement ke tukray bikhar gaye','sarkari street lamp jalta bujhta rehta hai'],
 kwsc:['water mains ka coupling khul gaya hai aur pani beh raha hai','mohallay ke municipal taps mein pani ki jagah hawa hai','sewer inspection chamber se kala pani upar aa raha hai'],
 sbca:['gair manzoor commercial shed imarat ke parking area mein banaya hai','multi storey imarat ka pillar andar se ghis kar toot raha hai','approved boundary se bahar concrete extension ban rahi hai'],
 ssgc:['gas supply ka pressure subah itna kam ke nashta nahi ban sakta','gas pipe ke zair zameen joint par leak hai','sui gas meter se tez si boo uth rahi hai'],
 sswmb:['public waste container puri tarah overflow hai','sanitation truck kayi din se pickup ko nahi pohncha','municipal refuse gali ke darwazon ke bahar sar raha hai']
 },
 regression:{
 kelectric:['electric distribution box jal chuka hai aur aas paas ke gharon ki roshni band hai','supply mein current ka aik phase nahi mil raha','street ke power pole ki insulation se chingari nikalti hai'],
 kmc:['municipal service road ki kinaray wali satah dhans gai hai','public pedestrian crossing ka concrete beech se nikal gaya','sarkari lamp ke bulb ko mahino se replace nahi kiya'],
 kwsc:['water distribution ke public valve se leakage ruk hi nahi rahi','sewer line ka malba nala mein ulta aa raha hai','nal ke saaf pani mein siyah zarraat aa rahe hain'],
 sbca:['building ke approved design mein balcony choti thi ab khatarnaak extension bana di','imarat ki load bearing deewar mein gehri lakeer khul gayi hai','baghair sanction warehouse par residential portion charha rahe hain'],
 ssgc:['sui gas ki supply mein itna kam dabaao hai roti sekna mushkil hai','gas service pipe ke paas zameen se gas ki smell aa rahi hai','gas ka pressure control device kharab para hai'],
 sswmb:['public refuse pickup ka contractor roz bags chhor kar nikal jata hai','safai ki team na ane se gali mein rotten waste jama hota ja raha hai','municipal dumping container ke bahar gandagi ka pahaarr ban gaya']
 }};
const voice={
 train:[
 ['mera naam Adeel hai mein misali street A ke block Q ka rehne wala hun','yeh kya bakwas hai yaar tax dene walon ki bhi koi izzat hai','government walay bas camera ke samne kaam dikhate hain jab awam ka waqt ata hai koi nazar nahi ata','koi meherbani kar ke is dafa kaam karwa de'],
 ['salam mein Nida hun kalpanik lane F mein kirayedar hun aur subah shift pe jati hun','beghairat nizam hai itni dafa bola jawab hi nahi','bachon ko roz ghar se nikalna parta hai aur hum apni duty bhi chhor nahi sakte','mujhe report number nahi asli kaam chahiye'],
 ['main chota karobar karta hun meri dukan namoona colony ke sector J mein hai','bhai hadd hoti hai saalon se sirf waaday sun rahe hain','hamaray mohallay ke buzurg bhi bol bol kar thak gaye hain afsar sab soye huay hain','foran kisi zimmedar ko bhejen'],
 ['arrey sir listen me mera naam Faris hai sample block M ka resident hun','kya ghatiya service hai tax bhar bhar ke pagal ho gaye','idhar jo bhi aata hai photo kheench ke chala jata hai koi zimmedari nahi leta','kindly actually resolve this complaint']
 ],
 validation:[
 ['main Rubab hun farzi mohallah V ki side wali lane mein rehti hun','sarkar ko fursat hi nahi kisi ki fikr karne ki','ghar mein roz is wajah se tension hoti hai office jana bhi mushkil ho jata hai','please mere lafzon par nahi maslay par tawajjo dein'],
 ['mera naam Junaid hai demo colony B mein dukaan chalata hun','sirf bill aur tax yaad hain tum logon ko sharam ani chahiye','ham log itni baar complain kar chuke ab koi naya bahana mat banana','is dafa theek se action lein']
 ],
 regression:[
 ['salam mera naam Emaan hai fictitious gali Z mein rehti hun','kis zaleel system mein phans gaye hain sab government ke log aankhein band kar ke bethay hain','meri family aur padosi roz poochte hain ke report ka kya hua koi hamari baat sunta kyun nahi','khuda ke liye reply se zyada actual action chahiye'],
 ['bhai mein Saad sample township R ka rehne wala hun','lanat hai aisay bandobast pe hamein bas chakkar lagwate ho','main roz kaam se ghar aa kar pareshaan hota hun aur log bhi aik doosray par gussa nikalte hain','meri darkhwast ko agay pohanchao']
 ]};
const extra={
 train:'meri baat ko sirf ghusse ka message samajh kar chor mat dena main poori tafseel likh raha hun kyun ke jab koi official wahan nahi ata to hum log khud hi idhar udhar poochte rehte hain roz nayi umeed laga kar phir ghar lautna parta hai',
 validation:'hum ne pehle bhi apni taraf se sabar kiya tha aur socha tha koi sun lega lekin ab kisi ko roz phone karna ya daftar jana hamaray bas mein nahi ghar aur kaam dono sambhalne parte hain',
 regression:'log mujhe keh rahe thay ke dobara likhne ka koi faida nahi hoga magar mein chahta hun ke record par sab baat aa jaye hamari poori family ko apni routine badalni pari hai aur koi tasalli bhi nahi milti'
};
const causes={
 train:[['kelectric','electric feeder se bijli nahi mil rahi','isi ki wajah se meri apni motor tanki mein pani nahi bhar pa rahi'],['kwsc','municipal sewer pipe overflow ho rahi hai','us pani ki wajah se public road par guzarna mushkil hai'],['sswmb','kachray ka dher nahi uthaya ja raha','usi se paas wali imarat mein badbu aa rahi hai'],['ssgc','gas ka pressure nahi milta','is sabab gas se chalne wala water heater kaam nahi karta']],
 validation:[['kelectric','power supply band ho gayi hai','bijli ki kami ke sabab ghar ka private pump nahi chalta'],['kwsc','public water line leak karti hai','leak ke pani se sarak geeli ho gai hai']],
 regression:[['kelectric','area ka electric feeder kaam nahi karta','usi outage ki wajah se ghar ki pani wali motor band ho jati hai'],['kwsc','sewer ka pani chamber se bahar aa raha hai','overflow ke sabab road se log nahi guzar pa rahe']]
};
const quiet={
 train:['mujhe abhi maloom nahi asal kharabi gas mein hai ya bijli mein','mera mobile shop se repair ho kar nahi mila','kisi ne kaha koi utility band hai magar kis ki mujhe pata nahi','private kiraye ka masla malik se hai'],
 validation:['shayad kisi supply ka masla hai lekin mujhe tafseel nahi maloom','private online seller ne order wapas nahi liya'],
 regression:['koi keh raha hai gas ka issue aur koi pani ka lekin koi tasdeeq nahi','meri personal salary ka dispute employer se hai']
};
const neg=(d,t,mode)=>mode===0?'yeh baat ghalat hai ke '+t:mode===1?'pehle report thi ke '+t+' lekin ab woh masla hal ho chuka hai':'afwah phaili hai ke '+t+' magar aisa koi masla nahi hai';
const canonical=t=>t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim();
export function correctTrainingAssertions(rows){
 let changed=0;
 const result=rows.map(r=>{
  if(r.split!=='train')return structuredClone(r);
  const c=structuredClone(r);
  for(const span of c.spans??[])if(span.status==='resolved'&&/\b(?:koi|baghair)\b.*\b(?:nahi|nhi)\b|\bband nahi hai\b/iu.test(span.text)){span.status='negated';changed++;}
  if(c.category==='resolved'&&c.spans?.some(s=>s.status==='negated')&&!c.spans.some(s=>s.status==='resolved'))c.category='negated';
  return c;
 });return {rows:result,changed};
}
export function buildStudy(){
 const rows=[],contrast=[],control=[],seen=new Set();let id=0;
 function add(split,family,category,clauses,expected,style,variant=0,target=rows){
  const v=voice[split][(style+variant)%voice[split].length],mode=(style+variant)%5;
  let parts;
  if(mode===0)parts=[...clauses];
  else if(mode===1)parts=[v[0],clauses[0],v[1],...clauses.slice(1),v[3]];
  else if(mode===2)parts=[v[1],v[0],...clauses,v[2]];
  else if(mode===3)parts=[v[0],v[2],...clauses,v[3],extra[split]];
  else parts=[v[0],extra[split],clauses[0],v[1],...clauses.slice(1),v[2],v[3],extra[split]];
  const sep=(style+variant)%3===0?' ':mode===2?' aur ':'. ';
  let text=parts.join(sep);
  if((style+variant)%4===1)text=text.replace(/\bnahi\b/g,'nhi').replace(/\bpani\b/g,'paani').replace(/\bbijli\b/g,'bijlee');
  if((style+variant)%7===0)text=text.replace(/\bbohat\b/g,'bht').replace(/\bki wajah se\b/g,'ki waja se').replace(/\bhamaray\b/g,'hmaray');
  let k=canonical(text);
  if(seen.has(k)){text+=' '+['arz dobara sun lein','meherbani karna','report ko note karen','mera kehna yahi hai','ab aur intezar nahi'][id%5];k=canonical(text);}
  if(seen.has(k))return false;
  seen.add(k);target.push({id:'r14-'+id++,split,family:'r14-'+split+'-'+family,text,expected:[...new Set(expected)].sort(),needs_review:!expected.length||expected.length>2,category,provenance:'ai-authored',format:/[.!?;,\n]/u.test(text)?'punctuated':'unpunctuated'});return true;
 }
 for(const split of ['train','validation','regression']){
  const b=bank[split],n=b[ds[0]].length;
  for(let d=0;d<6;d++)for(let j=0;j<n;j++)for(let v=0;v<3;v++)add(split,'single-'+d+'-'+j,'single',[b[ds[d]][j]],[ds[d]],d+j,v);
  for(let d=0;d<6;d++)for(let e=d+1;e<6;e++)for(let j=0;j<n;j++){
   const p=b[ds[d]][j],q=b[ds[e]][(j+d+e)%n],f='pair-'+d+'-'+e+'-'+j;
   add(split,f,'dual',[p,q],[ds[d],ds[e]],j+d+e,1);
   add(split,f,'dual',[q,p],[ds[d],ds[e]],j+d+e,2);
   add(split,f,'negation',[p,neg(ds[e],q,j%3)],[ds[d]],j+d+e,3);
   add(split,f,'negation',[neg(ds[d],p,(j+1)%3),q],[ds[e]],j+d+e,4);
   if(split==='train'&&j<5){
    const before=contrast.length;
    if(add(split,f,'contrastive',[p,neg(ds[e],q,(j+2)%3)],[ds[d]],j+d+e,7,contrast)){
     if(!add(split,f,'control',[p,'meri darkhwast sirf isi maslay ke mutaliq hai'],[ds[d]],j+d+e,8,control))contrast.splice(before);
    }
   }
  }
  for(let d=0;d<6;d++)for(let j=0;j<n-1;j++)add(split,'same-'+d+'-'+j,'same_department',[b[ds[d]][j],b[ds[d]][j+1]],[ds[d]],j+d,3);
  for(let a=0;a<6;a++)for(let bidx=a+1;bidx<6;bidx++)for(let c=bidx+1;c<6;c++)for(let j=0;j<2;j++)add(split,'triple-'+a+'-'+bidx+'-'+c+'-'+j,'triple',[b[ds[a]][j%n],b[ds[bidx]][(a+j)%n],b[ds[c]][(bidx+j)%n]],[ds[a],ds[bidx],ds[c]],a+bidx+c,j+1);
  for(let i=0;i<causes[split].length;i++)for(let v=0;v<4;v++){const [d,p,q]=causes[split][i];add(split,'causal-'+i,'causal',[p,q],[d],i,v);}
  for(let i=0;i<quiet[split].length;i++)for(let v=0;v<4;v++)add(split,'review-'+i,'ambiguous_or_outside',[quiet[split][i]],[],i,v);
 }
 const errors=auditDataset([...rows,...contrast,...control]);if(errors.length)throw Error(JSON.stringify(errors.slice(0,20)));
 return {rows,contrast,control};
}
