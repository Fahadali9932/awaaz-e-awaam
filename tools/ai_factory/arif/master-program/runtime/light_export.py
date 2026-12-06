"""Generate a static WASM inference kernel from the exact frozen float32 weights.
No runtime framework, no weights changed, no external inference service."""
import sys,json,struct,math
from pathlib import Path
import torch
from safetensors.torch import load_file
O=Path('runtime-verification');O.mkdir(exist_ok=True)
import hashlib
paths={'o':Path('frozen/student/independent-output/student.safetensors'),'c':Path('frozen/final/final20k-output/dual-stage2.safetensors')}
expected={'o':'bc363ec82b6e5b65524eb9355dcd5a020f7568ba42240a99ac7571f958a91ab9','c':'922fa9e086f45e3798158209448e2d4be12c2b92c2177e5d919587dffa1b5fb8'}
parts=['/* frozen weights, little-endian IEEE float32 */']
for prefix,p in paths.items():
 assert hashlib.sha256(p.read_bytes()).hexdigest()==expected[prefix]
 tensors=load_file(str(p))
 for name,t in tensors.items():
  key=prefix+'_'+name.replace('.','_')
  assert t.dtype==torch.float32
  # clang consumes exact hexadecimal floats, avoiding decimal rounding.
  flat=(t.permute(0,2,1).contiguous() if name.endswith('conv.weight') else t).flatten().tolist()
  parts.append('static const float '+key+'['+str(len(flat))+']={'+','.join(float(x).hex()+'f' for x in flat)+'};')
 parts.append('#define '+prefix.upper()+'_VOCAB '+str(tensors['word.weight'].shape[0]))
(O/'weights.h').write_text('\n'.join(parts)+'\n')
print('LIGHT_WEIGHTS '+json.dumps({k:expected[k] for k in paths}),flush=True)
