/** Diagnostic only after initial frozen scoring. This set is now inspected. */
import {buildFinalChallenge} from "./final_challenge.ts";
import {decideGraph,parseScopes,ownership} from "./graph_engine.ts";
import {normalizeV5} from "./concepts.ts";
import {same} from "../decision_phase_b/contracts.ts";
const seen=new Set<string>();
let count=0;
for(const x of buildFinalChallenge()){
 const d=decideGraph(x.text),actual=d.state==="ready"?d.departments:"defer";
 if(same(x.expected,actual))continue;
 const key=x.bucket+":"+x.language+":"+x.expected+":"+actual+":"+d.reason;
 if(seen.has(key)&&actual==="defer")continue;seen.add(key);
 console.log("V5_FINAL_DIAGNOSTIC "+JSON.stringify({id:x.id,bucket:x.bucket,language:x.language,expected:x.expected,actual,reason:d.reason,text:x.text,normal:normalizeV5(x.text),scopes:parseScopes(x.text).scopes}));
 if(++count>=100)break;
}
