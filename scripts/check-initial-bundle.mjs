import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = 'dist';
const manifest = JSON.parse(await readFile(join(root, '.vite/manifest.json'), 'utf8'));
const entry = Object.keys(manifest).find(key => manifest[key].isEntry);
assert.ok(entry, 'Production entry missing');
const seen = new Set();
const files = new Set();
function visit(key) {
  if (seen.has(key)) return;
  seen.add(key);
  const item = manifest[key];
  assert.ok(item, 'Manifest reference missing: ' + key);
  if (item.file.endsWith('.js')) files.add(item.file);
  for (const dependency of item.imports || []) visit(dependency);
}
visit(entry);
let bytes = 0, gzip = 0;
for (const file of files) {
  const content = await readFile(join(root, file));
  bytes += content.length;
  gzip += gzipSync(content).length;
}
console.log(JSON.stringify({ entry, initialJsFiles: [...files], initialJsBytes: bytes, initialJsGzipBytes: gzip, baselineJsBytes: 3426580, baselineJsGzipBytes: 854030 }, null, 2));
// The initial static import graph must improve on the previously measured build.
// Dynamic route payloads are measured separately by the manifest, not counted here.
assert.ok(bytes < 3426580, 'Initial JS must be smaller than the prior single bundle');
assert.ok(gzip < 854030, 'Compressed initial JS must improve on baseline');
