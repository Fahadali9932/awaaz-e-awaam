import {generate} from "../decision_v5/stress60k_generator.ts";
import {decideGraph,parseScopes,ownership} from "../decision_v5/graph_engine.ts";
import {normalizeV5} from "../decision_v5/concepts.ts";
const seen=new Set<string>();
for(const x of generate(10000)){
 if(x.bucket==="single"&&x.flags.long&&x.id.endsWith("-0"))continue;
 const d=decideGraph(x.text),actual=d.state==="ready"?d.departments:"defer";
 if(JSON.stringify(actual)===JSON.stringify(x.expected))continue;
 const key=[x.primary,x.bucket,x.language,d.reason,x.families[0]].join("/");
 if(seen.has(key))continue;
 seen.add(key);
 if([...seen].filter(k=>k.startsWith(x.primary+'/')).length<=45)console.log("V6_DIAG "+JSON.stringify({id:x.id,bucket:x.bucket,primary:x.primary,language:x.language,families:x.families,expected:x.expected,actual,reason:d.reason,normal:normalizeV5(x.text),scopes:parseScopes(x.text).scopes.map(s=>({role:s.role,owners:s.owners,text:s.text}))}));

}
