/** Compact versioned research artifact; deterministic little-endian int16 weights. */
import {validModel,type Model} from "./learner.ts";
import {sha256} from "./contracts.ts";
export type Compact={schema:1;codec:"int16-le";dimension:number;heads:number;scales:number[];bias:number[];payload:string;trainingHash:string;examples:number;epochs:number;sha:string};
const encode=(b:Uint8Array)=>{let s="";for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.slice(i,i+8192));return btoa(s);};
export async function compress(m:Model):Promise<Compact>{
 if(!validModel(m))throw Error("invalid full model");
 const bytes=new Uint8Array(m.heads*m.dimension*2),view=new DataView(bytes.buffer),scales:number[]=[];
 for(let h=0;h<m.heads;h++){
  const scale=Math.max(...m.weights[h].map(Math.abs),1e-9)/32767;scales.push(scale);
  for(let i=0;i<m.dimension;i++)view.setInt16((h*m.dimension+i)*2,Math.round(m.weights[h][i]/scale),true);
 }
 const body={schema:1 as const,codec:"int16-le" as const,dimension:m.dimension,heads:m.heads,scales,bias:m.bias.slice(),payload:encode(bytes),trainingHash:m.trainingHash,examples:m.examples,epochs:m.epochs};
 return {...body,sha:await sha256(JSON.stringify(body))};
}
export async function decompress(c:Compact):Promise<Model>{
 if(!c||c.schema!==1||c.codec!=="int16-le"||c.dimension!==4096||c.heads!==7||!Array.isArray(c.scales)||c.scales.length!==7||c.scales.some(x=>!Number.isFinite(x)||x<=0||x>1)||typeof c.payload!=="string"||c.payload.length>100000)throw Error("invalid compact metadata");
 const {sha,...body}=c;
 if(sha!==await sha256(JSON.stringify(body)))throw Error("compact integrity check");
 const bytes=Uint8Array.from(atob(c.payload),x=>x.charCodeAt(0));
 if(bytes.length!==c.heads*c.dimension*2)throw Error("compact length");
 const view=new DataView(bytes.buffer),weights:number[][]=[];
 for(let h=0;h<c.heads;h++)weights.push(Array.from({length:c.dimension},(_,i)=>view.getInt16((h*c.dimension+i)*2,true)*c.scales[h]));
 const model:Model={schema:1,dimension:c.dimension,heads:c.heads,weights,bias:c.bias.slice(),trainingHash:c.trainingHash,examples:c.examples,epochs:c.epochs};
 if(!validModel(model))throw Error("decoded model invalid");
 return model;
}
