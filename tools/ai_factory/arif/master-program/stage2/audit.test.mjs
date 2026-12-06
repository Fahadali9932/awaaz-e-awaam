import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parsePilot,readCandidate,validate,gate,TARGETS} from './audit.mjs';
const pilot=parsePilot(fs.readFileSync(new URL('./pilot.txt',import.meta.url),'utf8'));
test('direct pilot structural and offset contracts',()=>{assert(pilot.length>=150);assert.deepEqual(validate(pilot),[]);});
test('same family contrast preserves or changes actionable set as intended',()=>{
 const f=pilot.filter(x=>x.family==='mp2-t-min01');assert.equal(f.length,2);assert.deepEqual(f[0].expected,['kelectric','kwsc']);assert.deepEqual(f[1].expected,['kelectric']);assert.equal(f[1].relations[0].type,'causes_consequence');
 const inv=pilot.filter(x=>x.family==='mp2-t-min05');assert.equal(inv.length,2);assert.deepEqual(inv[0].expected,inv[1].expected);
});
test('review for unknown ownership, no fault or triple',()=>{assert(pilot.filter(r=>r.category==='jurisdiction_unknown').every(r=>r.needs_review));assert(pilot.filter(r=>r.expected.length>2).every(r=>r.needs_review));});
test('stage3 fails closed for missing records, source screening, sealed data or semantic review',()=>{
 const ok={counts:TARGETS,errors:[],overlaps:[],semanticReviewed:100,failureSemanticReviewed:200,sourceAdmission:true,holdoutSealed:true};
 assert.equal(gate(ok).eligible,true);
 for(const patch of [{counts:{train:599}},{errors:['bad']},{overlaps:[{family_overlap:1}]},{semanticReviewed:99},{failureSemanticReviewed:199},{sourceAdmission:false},{holdoutSealed:false}])assert.equal(gate({...ok,...patch}).stage3_authorized,false);
});

test('expanded corpus preserves the original pilot and audits new independently authored rows',()=>{const a=readCandidate();assert.equal(a.length,435);assert.deepEqual(a.slice(0,pilot.length),pilot);assert.deepEqual(validate(a),[]);const lens=a.map(r=>r.text.trim().split(/\s+/u).length);assert(lens.some(n=>n>100));assert(lens.some(n=>n<=10));assert(a.some(r=>/[.!?;,]/u.test(r.text)));});
