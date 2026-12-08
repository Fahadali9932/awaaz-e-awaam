import {buildFinalChallenge} from "./final_challenge.ts";
import {decideGraph,parseScopes} from "./graph_engine.ts";
const xs=buildFinalChallenge();let correct=0,ready=0,wrong=0,review=0,reviewCorrect=0;const errors=[];
for(const x of xs){const d=decideGraph(x.text),actual=d.state==="ready"?d.departments:"defer";const expected=x.expected;const ok=JSON.stringify(actual)===JSON.stringify(expected);correct+=Number(ok);ready+=Number(actual!=="defer");wrong+=Number(!ok&&actual!=="defer");review+=Number(expected==="defer");reviewCorrect+=Number(expected==="defer"&&actual==="defer");if(!ok)errors.push({id:x.id,expected,actual,reason:d.reason,text:x.text,scopes:parseScopes(x.text).scopes});}
console.log("V5_INSPECTED "+JSON.stringify({total:xs.length,correct,ready,wrong,review,reviewCorrect}));for(const e of errors.slice(0,60))console.log("V5_INSPECTED_ERROR "+JSON.stringify(e));
