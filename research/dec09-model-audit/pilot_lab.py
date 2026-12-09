"""Local inference server for a saved full-encoder pilot. No training or remote calls."""
import argparse,json,os
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
os.environ["HF_HUB_OFFLINE"]="1";os.environ["TRANSFORMERS_OFFLINE"]="1"
import torch
from torch import nn
from transformers import AutoModel,AutoConfig,AutoTokenizer
from safetensors.torch import load_file
D=["kelectric","kmc","kwsc","ssgc","sswmb","sbca"]
N=dict(zip(D,["K-Electric","KMC","KWSC","SSGC","SSWMB","SBCA"]))
class Model(nn.Module):
 def __init__(self,cfg):
  super().__init__();self.encoder=AutoModel.from_config(cfg,trust_remote_code=False);h=cfg.hidden_size
  self.route=nn.Linear(h,7);self.state=nn.Linear(h,7);self.owner=nn.Linear(h,6)
 def forward(self,b):
  x=self.encoder(**b).last_hidden_state;mask=b["attention_mask"].unsqueeze(-1)
  return self.route((x*mask).sum(1)/mask.sum(1).clamp(min=1))
def open_model(path):
 cfg=AutoConfig.from_pretrained(path/"encoder-config",local_files_only=True,trust_remote_code=False)
 tok=AutoTokenizer.from_pretrained(path/"tokenizer",local_files_only=True,trust_remote_code=False)
 m=Model(cfg);m.load_state_dict(load_file(str(path/"model.safetensors")),strict=True);m.eval()
 policy=json.loads((path/"policy.json").read_text());training=json.loads((path/"training.json").read_text())
 t=float(policy["department_threshold"]);rt=float(policy["review_threshold"])
 assert 0<t<1 and 0<rt<1
 def classify(text):
  if not isinstance(text,str) or not text.strip() or len(text)>4000 or len(text.split())>200:raise ValueError("Enter a complaint of 1–200 words (maximum 4,000 characters).")
  b=tok(["query: "+text],padding=True,truncation=True,max_length=256,return_tensors="pt")
  with torch.inference_mode():p=m(b).sigmoid()[0].tolist()
  ds=sorted(d for d,v in zip(D,p[:6]) if v>=t);hold=p[6]>=rt or not 1<=len(ds)<=2
  return {"review":hold,"departments":[] if hold else ds,"display":"Under review" if hold else " + ".join(N[d] for d in ds)}
 return classify,policy,training
PAGE="""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Awaaz-e-Awam | Neural pilot lab</title><style>body{background:#101312;color:#f2f5f0;font:16px system-ui;margin:0;padding:6vw}main{max-width:760px;margin:auto}small,p{color:#aebbb0}h1{font-size:48px;letter-spacing:-.05em}textarea{width:100%;box-sizing:border-box;min-height:180px;background:#171d19;color:inherit;border:1px solid #36423a;border-radius:12px;padding:16px;font:inherit}button{background:#d0f378;color:#14200a;border:0;border-radius:9px;padding:14px 22px;margin-top:14px;font:700 16px system-ui;cursor:pointer}#out{font-size:36px;font-weight:700;color:#d0f378;overflow-wrap:anywhere}hr{border:0;border-top:1px solid #36423a;margin-top:32px}</style><main><small>AWAAZ-E-AWAM / EXPERIMENTAL NEURAL MODEL</small><h1>Classifier Lab.</h1><p>Local inference only. This checkpoint is not approved for production.</p><form><label for=c>Complaint</label><textarea id=c maxlength=4000 required autocomplete=off placeholder="Enter a complaint..."></textarea><button>Classify complaint</button></form><hr><small>CLASSIFICATION RESULT</small><p id=out role=status aria-live=polite>—</p><p>Nothing is submitted to the citizen portal or a department.</p></main><script src="/app.js"></script></html>"""
JS="""const f=document.querySelector('form'),o=document.querySelector('#out'),c=document.querySelector('#c');f.addEventListener('submit',async e=>{e.preventDefault();o.textContent='Classifying…';try{const r=await fetch('/classify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:c.value})});const d=await r.json();o.textContent=r.ok?d.display:d.error||'Classifier unavailable';}catch{ o.textContent='Classifier unavailable';}});"""
def main():
 p=argparse.ArgumentParser();p.add_argument("checkpoint",type=Path);p.add_argument("--port",type=int,default=8766);p.add_argument("--text");a=p.parse_args()
 torch.set_num_threads(2);classify,policy,training=open_model(a.checkpoint)
 if a.text is not None:print(json.dumps(classify(a.text),ensure_ascii=False));return
 class Handler(BaseHTTPRequestHandler):
  def log_message(self,*args):pass
  def send(self,status,body,ctype):
   b=body.encode("utf-8");self.send_response(status);self.send_header("Content-Type",ctype);self.send_header("Content-Length",str(len(b)));self.send_header("Cache-Control","no-store");self.send_header("X-Content-Type-Options","nosniff");self.send_header("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");self.end_headers();self.wfile.write(b)
  def do_GET(self):
   if self.path=="/":self.send(200,PAGE,"text/html; charset=utf-8")
   elif self.path=="/app.js":self.send(200,JS,"application/javascript; charset=utf-8")
   else:self.send(404,"Not found","text/plain")
  def do_POST(self):
   if self.path!="/classify":self.send(404,"Not found","text/plain");return
   try:
    host=self.headers.get("Host","");origin=self.headers.get("Origin","")
    if host not in (f"127.0.0.1:{a.port}",f"localhost:{a.port}") or origin not in ("",f"http://{host}") or self.headers.get_content_type()!="application/json":raise ValueError("Invalid local request.")
    size=int(self.headers.get("Content-Length","0"))
    if not 0<size<=20000:raise ValueError("Invalid request size.")
    q=json.loads(self.rfile.read(size));d=classify(q["text"])
    self.send(200,json.dumps(d),"application/json")
   except (ValueError,KeyError,TypeError):self.send(400,json.dumps({"error":"Invalid complaint or request."}),"application/json")
   except Exception:self.send(503,json.dumps({"error":"Classifier unavailable."}),"application/json")
 print("Experimental checkpoint:",training["model"],"calibration gate:",policy["calibration_gate"])
 print(f"Open http://127.0.0.1:{a.port} (local only)",flush=True);ThreadingHTTPServer(("127.0.0.1",a.port),Handler).serve_forever()
if __name__=="__main__":main()
