/**
 * Bounded evidence-only linguistic projection, never persisted as citizen text.
 * Each output character carries its source interval so evidence offsets remain
 * meaningful after an alias expansion. No probabilistic guessing or new facts.
 */
export type Projection={text:string;starts:number[];ends:number[]};
export function projectComplaint(raw:string):Projection{
  let p:Projection={text:raw,starts:Array.from({length:raw.length},(_,i)=>i),ends:Array.from({length:raw.length},(_,i)=>i+1)};
  const apply=(pattern:RegExp,replacement:(m:RegExpMatchArray)=>string)=>{
    const out:Projection={text:"",starts:[],ends:[]};let from=0;
    const copy=(a:number,b:number)=>{out.text+=p.text.slice(a,b);out.starts.push(...p.starts.slice(a,b));out.ends.push(...p.ends.slice(a,b));};
    for(const m of p.text.matchAll(pattern)){
      const i=m.index!,end=i+m[0].length;copy(from,i);
      const value=replacement(m);out.text+=value;
      for(let j=0;j<value.length;j++){out.starts.push(p.starts[i]);out.ends.push(p.ends[end-1]);}
      from=end;
    }
    copy(from,p.text.length);p=out;
  };
  // Gender/inflection aliases for completed repairs. This preserves the
  // completed aspect rather than interpreting a request to repair.
  apply(/\brepair\s+ho\s+chuka\s+hai\b/giu,()=>"repair ho chuki hai");
  apply(/\b(?:ghair|gheir|illegal)\s+(?:qanooni\s+)?tameer\b/giu,()=>"ghair qanooni construction");
  apply(/\belectric(?:ity)?\s+cables?\b/giu,()=>"electric wire");
  apply(/\b(?:electric\s+)?wire\s+(?:is|has\s+been)\s+broken\b/giu,()=>"electric wire toot");
  apply(/\b(?:water\s+)?pipeline\s+(?:is\s+)?leaking\b/giu,()=>"water pipeline leak");
  // Street denotes a municipal road only when a pothole predicate is attached.
  apply(/\bstreet(\s+(?:number|no\.?)\s*\d+)?\s+(?:par|pe|has|with)\s+(?:deep\s+)?potholes?\b/giu,m=>"road"+(m[1]??"")+" par potholes");
  // Explicit denial of a defect, not a service outage ("pani nahi aa raha").
  apply(/\b(road|sarak|sadak|footpath|pole|transformer|wire)\s+(?:bilkul\s+)?kharab\s+nahi\s+(?:hai|hain)\b/giu,m=>m[1]+" ka masla nahi hai");
  // This form explicitly denies a complaint and affirms normal operation.
  // Keep the asset and polarity; do not rewrite "no supply" as "no problem".
  apply(/\b(?:ham|hum)\s+(sarak|road|pani(?:\s+ki\s+pipeline)?|bijli|gas|kachra(?:\s+collection)?)\s+ki\s+complaint\s+nahi\s+kar\s+rahe\s*,\s*(?:wo|woh)\s+bilkul\s+theek\s+hai\b/giu,m=>{
    const noun=m[1].toLowerCase().startsWith("pani")?"pani":m[1].toLowerCase().startsWith("kachra")?"kachra":m[1];
    return noun+" ka koi masla nahi hai";
  });
  return p;
}
export function mapInterval(p:Projection,start:number,end:number):[number,number]|null{
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>p.text.length)return null;
  return [p.starts[start],p.ends[end-1]];
}
