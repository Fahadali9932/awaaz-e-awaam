import fs from 'node:fs';
import crypto from 'node:crypto';
import {normalize} from '../../run013/diagnostics.mjs';
import {buildStudy} from '../../run014/dataset.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const rows=p=>fs.readFileSync(p,'utf8').split(/\r?\n/).filter(s=>s.trim()).map(JSON.parse);
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const source={validation_legacy:rows('frozen/run010/selection.jsonl'),validation_narrative:rows('frozen/run011/validation.jsonl'),validation_new:buildStudy().rows.filter(r=>r.split==='validation')};
const manifest=read('frozen/run014/data-manifest.json');
for(const [n,a] of Object.entries(source))if(sha(a.map(r=>JSON.stringify(r)).join('\n')+'\n')!==manifest.hashes[n])throw Error('validation source mismatch '+n);
const f=read('frozen/stage2/failure-audit-200.json'),done=new Set(['failure-semantic-review.txt',...Array.from({length:4},(_,i)=>'failure-review-batch'+(i+1)+'.txt')].flatMap(n=>fs.readFileSync(new URL('./'+n,import.meta.url),'utf8').split(/\r?\n/).filter(x=>/^validation_/.test(x)).map(x=>x.split('|')[0])));
if(f.length!==200||done.size!==164)throw Error('unexpected review base');
const pii=/(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{5}[- ]?\d{7}[- ]?\d\b|(?:\+?92[- ]?|0)3\d{2}[- ]?\d{7}\b|https?:\/\/|\b\d{8,}\b)/i;
let n=0,legacy=0,excluded=0;
for(const a of f){
 if(done.has(a.id))continue;
 if(!source[a.source]){legacy++;continue;}
 const idx=Number(a.id.slice(a.source.length+1)),r=source[a.source][idx];
 if(!r||sha(normalize(r.text))!==a.text_sha256)throw Error('row hash mismatch '+a.id);
 if(a.source==='validation_legacy'&&!/^(validation_L[1-5]|safety_calibration|authored_validation_review)$/.test(r.source??'')){legacy++;continue;}
 if(pii.test(r.text)){excluded++;continue;}
 const d={id:a.id,text:r.text,expected:a.expected,predicted:a.predicted,review:a.review,needs_review:a.needs_review,category:a.category,spans:r.spans?.map(s=>[s.status,s.department,s.text])??null};
 console.log('REVIEW_QUEUE '+JSON.stringify(d));n++;
}
console.log('REVIEW_QUEUE_SUMMARY '+JSON.stringify({n,legacy_unexposed:legacy,pii_pattern_excluded:excluded,already_reviewed:done.size}));
