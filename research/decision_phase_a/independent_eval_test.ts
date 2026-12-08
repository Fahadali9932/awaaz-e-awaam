import {parseRows} from "./independent_eval.ts";
function check(x:unknown,m:string){if(!x)throw Error(m);}
function rejects(raw:string){try{parseRows(raw,"synthetic-smoke");return false;}catch{return true;}}
const base={id:"case001",family:"family001",language:"roman_urdu",bucket:"single",text:"Sarak toot gayi hai.",first:["kmc"],second:["kmc"]};
Deno.test("private evaluator accepts valid schema and rejects unadjudicated disagreement",()=>{
 check(parseRows(JSON.stringify(base),"synthetic-smoke").length===1,"valid");
 check(rejects(JSON.stringify({...base,second:["kwsc"]})),"unadjudicated");
 check(parseRows(JSON.stringify({...base,second:["kwsc"],adjudicated:["kmc"]}),"synthetic-smoke").length===1,"adjudicated");
 check(rejects(JSON.stringify({...base,first:["kmc","kwsc","ssgc"]})),"over cap label");
});
Deno.test("private evaluator rejects duplicate normalized text and obvious identifiers",()=>{
 check(rejects([base,{...base,id:"case002",text:"sarak toot gayi hai!"}].map(x=>JSON.stringify(x)).join("\n")),"duplicate text");
 check(rejects(JSON.stringify({...base,text:"Sarak toot gayi hai 03009999999"})),"phone");
 check(rejects(JSON.stringify({...base,text:"Sarak toot gayi hai test@example.invalid"})),"email");
 check(rejects(JSON.stringify({...base,text:"Sarak toot gayi hai 12345-1234567-1"})),"identifier");
});
