import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSemantic} from './semantic.mjs';
import {auditNarratives} from '../run011/narratives.mjs';
test('deterministic annotated corpus has exact spans and no cross-split leakage',()=>{
 const a=buildSemantic();assert.deepEqual(a,buildSemantic());assert.deepEqual(auditNarratives(a.rows),[]);assert(a.rows.length>650);
});
test('every split includes all 15 independent pairs and unpunctuated text',()=>{
 for(const split of ['train','validation','regression']){
  const a=buildSemantic().rows.filter(r=>r.split===split);
  assert.equal(new Set(a.filter(r=>r.category==='dual').map(r=>r.expected.join('+'))).size,15);
  assert(a.filter(r=>r.format==='unpunctuated').length/a.length>=.4);
  for(const cat of ['single','dual','negated','resolved','same_department','triple','causal','causal_reverse','causal_plus_independent','ambiguous','out_of_scope'])assert(a.some(r=>r.category===cat),cat);
 }
});
test('causal relations never count dependent symptoms as independent faults',()=>{
 for(const r of buildSemantic().rows.filter(r=>r.category.startsWith('causal'))){
  const rel=r.relations.find(e=>e.type==='causes_consequence');
  assert(rel);const a=r.spans.find(s=>s.id===rel.from),b=r.spans.find(s=>s.id===rel.to);
  assert.equal(a.status,'affirmed');assert.equal(b.status,'consequence');
  assert.equal(r.expected.length,r.category==='causal_plus_independent'?2:1);
 }
});
test('contrast families remain within their split and contain differing labels',()=>{
 const a=buildSemantic().rows.filter(r=>r.family.includes('-contrast-')),m=new Map();
 for(const r of a){if(!m.has(r.family))m.set(r.family,[]);m.get(r.family).push(r);}
 for(const rs of m.values()){assert.equal(new Set(rs.map(r=>r.split)).size,1);assert(new Set(rs.map(r=>r.expected.join('+'))).size>=2);}
});
