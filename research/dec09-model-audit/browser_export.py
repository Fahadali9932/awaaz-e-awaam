"""Export the verified E5 checkpoint for browser inference. No training or complaint data published."""
import json,os
from pathlib import Path
import torch,onnxruntime as ort,numpy as np
from transformers import AutoConfig,AutoTokenizer
from safetensors.torch import load_file
from pilot_lab import Model,open_model,D
root=Path(os.environ["RUNNER_TEMP"]);ck=root/"pilot";dest=Path("lab-site/model");dest.mkdir(parents=True,exist_ok=True)
torch.set_num_threads(2)
cfg=AutoConfig.from_pretrained(ck/"encoder-config",local_files_only=True)
tok=AutoTokenizer.from_pretrained(ck/"tokenizer",local_files_only=True)
m=Model(cfg);m.load_state_dict(load_file(str(ck/"model.safetensors")),strict=True);m.eval()
class Export(torch.nn.Module):
 def __init__(self,m):super().__init__();self.m=m
 def forward(self,input_ids,attention_mask):return self.m({"input_ids":input_ids,"attention_mask":attention_mask}).sigmoid()
e=Export(m).eval();x=tok(["query: light ni arhi"],return_tensors="pt")
with torch.no_grad():torch.onnx.export(e,(x["input_ids"],x["attention_mask"]),str(dest/"model.onnx"),input_names=["input_ids","attention_mask"],output_names=["probabilities"],dynamic_axes={"input_ids":{0:"batch",1:"sequence"},"attention_mask":{0:"batch",1:"sequence"},"probabilities":{0:"batch"}},opset_version=17,dynamo=False)
tok.save_pretrained(dest)
policy=json.loads((ck/"policy.json").read_text());(dest/"policy.json").write_text(json.dumps({"department_threshold":policy["department_threshold"],"review_threshold":policy["review_threshold"],"labels":D}))
session=ort.InferenceSession(str(dest/"model.onnx"),providers=["CPUExecutionProvider"])
classify,_,_=open_model(ck)
cases=["light ni arhi","light nhi aarahi","pani nahi aa raha","road toot gayi hai","gas aur bijli band hain","kachra nahi uthaya","mera mobile kharab hai"]
fixtures=[]
for text in cases:
 b=tok(["query: "+text],return_tensors="pt",truncation=True,max_length=256)
 with torch.no_grad():p=e(b["input_ids"],b["attention_mask"]).numpy()
 q=session.run(None,{"input_ids":b["input_ids"].numpy(),"attention_mask":b["attention_mask"].numpy()})[0]
 assert np.allclose(p,q,atol=1e-5,rtol=1e-5)
 fixtures.append({"text":text,"display":classify(text)["display"],"probs":p[0].tolist(),"input_ids":b["input_ids"][0].tolist()})
(root/"browser-fixtures.json").write_text(json.dumps(fixtures));print("ONNX_EXPORT_PARITY_OK",len(fixtures),flush=True)
