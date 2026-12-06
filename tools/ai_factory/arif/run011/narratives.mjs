import { banks, voices, nonfaults } from './seeds.mjs';
import { auditDataset } from '../gate.mjs';
const depts=['kelectric','kmc','kwsc','sbca','ssgc','sswmb'];
const sets=['train','validation','regression'];
const allowedStatus=new Set(['affirmed','consequence','negated','resolved','uncertain','context']);
const consequenceBank={
 train:[['kelectric','hamari gali mein bijli band hai','kwsc','bijli na hone ki wajah se ghar ki motor nahi chal rahi'],['kwsc','gutter overflow ho raha hai','kmc','gutter ke pani ki wajah se sarak par se guzarna mushkil hai'],['sswmb','kachray ke dher ko nahi uthaya ja raha','kwsc','usi kachray ki badboo ko log pani ki badboo samajh rahe hain']],
 validation:[['kelectric','electric feeder down hai','kwsc','power na milne se ghar ka pump ruk gaya hai'],['kwsc','municipal water pipe leak kar raha hai','kmc','usi pani ki wajah se footpath geela rehta hai'],['sswmb','koora jama rehne se dhuan aa raha hai','kelectric','dhuan ki wajah se electric khamba nazar nahi aata']],
 regression:[['kelectric','area mein supply ki bijli nahi mil rahi','kwsc','batti na hone ke sabab tanki mein motor se pani nahi bhar sakte'],['kwsc','sewerage se pani bahar ubal raha hai','kmc','usi overflow se public raste par traffic ruk jata hai'],['sswmb','kachray ka dhair jalaya ja raha hai','sbca','usi dhuen se bagal ki building mein saans lena mushkil hai']]
};
const ambiguous={
 train:['pata nahi asal mein gas ka issue hai ya bijli ka, kisi ne confirm nahi kiya','pani ka suna hai lekin supply band hai ya sirf ghar ka motor masla hai mujhe maloom nahi','kuch kharabi ki awaz aayi thi magar kis cheez mein woh nahi pata'],
 validation:['log keh rahe hain light ya water ka fault hai magar maine kuch dekha nahi','service ka koi issue hai shayad, main tafseel abhi nahi bata sakta','kis cheez ki line kharab hai gas ki ya water ki is par yaqeen nahi'],
 regression:['sirf itna maloom hai koi utility theek nahi chal rahi, kaun si woh confirm nahi','pados se mukhtalif khabrein mil rahi hain asal shikayat kya hai mujhe pata nahi','koi keh raha hai sewer aur koi keh raha hai private pipe ka masla hai, mujhe nahi maloom']
};
const outside={
 train:['mera private kiraya malik se dispute hai aur paisay wapas nahi kar raha','meri salary employer ne rok di hai','mere cousin ne mera personal phone udhar liya tha aur lautata nahi'],
 validation:['mere karobar mein partner se paison ka jhagra chal raha hai','school ka private fee refund nahi diya ja raha','online order ke kapray size mein ghalat niklay'],
 regression:['ghar ke andar wirasat ki taqseem ka family dispute hai','private dukandar ne mera advance wapas nahi kiya','meri job ka personal contract khatam kar diya gaya']
};
const fault=(department,text,status='affirmed')=>({department,text,status});
function assemble(split,family,category,parts,v,index,contrast_group=null){
 const voice=voices[split][v%voices[split].length],pieces=[],spans=[];
 let text='';
 const add=s=>{if(text)text+=' ';text+=s;};
 const addFault=p=>{
  if(text)text+=' ';
  const start=text.length;text+=p.text;
  spans.push({...p,id:'f'+spans.length,start,end:text.length});
  text+='.';
 };
 add(voice[0]+'.');
 // Vary position and separators; retain original text offsets.
 if(index%3===0)add(voice[1]+'.');
 for(let j=0;j<parts.length;j++){
  if(j>0&&index%4===1)add('aur suno');
  if(j>0&&index%4===2)add('is ke ilawa');
  if(j>0&&index%3===1)add(voice[1]+'.');
  addFault(parts[j]);
 }
 if(index%3!==0&&!(index%3===1&&parts.length>1))add(voice[1]+'.');
 add(voice[2]);
 const expected=[...new Set(spans.filter(s=>s.status==='affirmed'&&s.department).map(s=>s.department))].sort();
 const needs_review=expected.length===0||expected.length>2||spans.some(s=>s.status==='uncertain');
 const relations=[];
 const a=spans.filter(s=>s.status==='affirmed');
 if(category==='causal')relations.push({from:spans[0].id,to:spans[1].id,type:'causes_consequence'});
 else if(a.length>1)for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)relations.push({from:a[i].id,to:a[j].id,type:a[i].department===a[j].department?'same_department':'independent'});
 return {id:split+'-'+index,split,family:split+':'+family,category,text,expected,needs_review,provenance:'ai-authored',spans,relations,contrast_group:contrast_group?split+':'+contrast_group:null};
}
export function buildPilot(){
 const rows=[];
 for(const split of sets){
  let i=0;const b=banks[split];
  const add=(family,category,parts,v,contrast=null)=>rows.push(assemble(split,family,category,parts,v,i++,contrast));
  for(const d of depts)for(let n=0;n<b[d].length;n++)add('single-'+d+'-'+n,'single',[fault(d,b[d][n])],n);
  for(let x=0;x<depts.length;x++)for(let y=x+1;y<depts.length;y++){
   const a=depts[x],c=depts[y];
   const p=fault(a,b[a][y%b[a].length]),q=fault(c,b[c][x%b[c].length]);
   const family='pair-'+a+'-'+c;
   add(family,'dual',[p,q],x+y,family);
   add(family,'dual',[q,p],x+y+1,family);
   const other=nonfaults[split][c];
   add(family,'resolved',[p,fault(c,other,'resolved')],x+y+2,family);
   add(family,'negated',[p,fault(c,'yeh kehna ghalat hai ke '+b[c][(x+1)%b[c].length],'negated')],x+y+3,family);
  }
  for(let n=0;n<depts.length;n++){
   const d=depts[n];add('same-'+d,'same_department',[fault(d,b[d][0]),fault(d,b[d][1])],n);
   const ds=[d,depts[(n+1)%6],depts[(n+3)%6]];
   add('triple-'+n,'triple',ds.map((e,j)=>fault(e,b[e][(n+j)%b[e].length])),n);
  }
  for(const [n,[d,t,e,u]] of consequenceBank[split].entries())add('cause-'+n,'causal',[fault(d,t),fault(e,u,'consequence')],n);
  for(const [n,t] of ambiguous[split].entries())add('ambiguous-'+n,'ambiguous',[fault(null,t,'uncertain')],n);
  for(const [n,t] of outside[split].entries())add('outside-'+n,'out_of_scope',[fault(null,t,'context')],n);
 }
 return rows;
}
export function auditNarratives(rows){
 const errors=auditDataset(rows);
 for(const r of rows){
  const ids=new Set(),labels=new Set();
  if(!Array.isArray(r.spans)||!r.spans.length){errors.push(r.id+': missing spans');continue;}
  let prev=-1;
  for(const s of r.spans){
   if(!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<prev||s.end<=s.start||r.text.slice(s.start,s.end)!==s.text||ids.has(s.id)||!allowedStatus.has(s.status)||(s.department!==null&&!depts.includes(s.department)))errors.push(r.id+': invalid span');
   ids.add(s.id);prev=s.end;
   if(s.status==='affirmed'&&s.department)labels.add(s.department);
  }
  if([...labels].sort().join('+')!==r.expected.join('+'))errors.push(r.id+': label mismatch');
  if(!Array.isArray(r.relations)||r.relations.some(e=>!ids.has(e.from)||!ids.has(e.to)||e.from===e.to||!['causes_consequence','independent','same_department'].includes(e.type)))errors.push(r.id+': invalid relation');
  if(r.spans.some(s=>s.status==='uncertain')&&!r.needs_review)errors.push(r.id+': uncertainty requires review');
 }
 return errors;
}
