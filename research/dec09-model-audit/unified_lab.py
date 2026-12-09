"""Loopback-only comparison interface; no citizen submissions, logs or remote inference."""
import argparse,json,threading,os
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pilot_lab import open_model
PAGE="""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Awaaz-e-Awam | Classifier Lab</title><style>
:root{color-scheme:dark;font:16px system-ui;background:#101312;color:#f2f5f0}*{box-sizing:border-box}body{margin:0;padding:clamp(24px,6vw,80px)}main{max-width:820px;margin:auto}small{letter-spacing:.15em;text-transform:uppercase;color:#aebbb0}h1{font-size:clamp(32px,6vw,56px);letter-spacing:-.055em;margin:12px 0}p{color:#aebbb0;line-height:1.5}label{display:block;margin:20px 0 10px;font-weight:650}textarea{width:100%;min-height:160px;background:#171d19;color:inherit;border:1px solid #36423a;border-radius:12px;padding:16px;font:inherit;resize:vertical}button{background:#d0f378;color:#14200a;border:0;border-radius:10px;padding:14px 22px;margin-top:14px;font:700 16px system-ui;cursor:pointer}button:disabled{opacity:.6}section{margin-top:32px;border-top:1px solid #36423a;padding-top:12px}article{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;align-items:center;padding:20px 0;border-bottom:1px solid #36423a}article strong{font-size:20px;color:#d0f378;overflow-wrap:anywhere}.review{color:#f2c97d}.error{color:#ff9c9c}.note{font-size:13px;color:#aebbb0}article span{display:block;font-size:13px;color:#aebbb0}</style><main><small>Awaaz-e-Awam / Research only</small><h1>Classifier Lab.</h1><p>One complaint. Three real inference engines. No complaint submission or storage.</p><form><label for=complaint>Complaint</label><textarea id=complaint required maxlength=4000 autocomplete=off spellcheck=false placeholder="Roman Urdu, Urdu or English"></textarea><button id=submit>Compare all three</button></form><section aria-live=polite><small>Classification results</small><article><div>Archived combined<span>Historical routing approximation</span></div><strong id=baseline>—</strong></article><article><div>Repaired V6<span>Experimental rules and graph engine</span></div><strong id=candidate>—</strong></article><article><div>E5-small<span>New fine-tuned checkpoint · Failed release gate</span></div><strong id=e5>—</strong></article></section><p class=note>Local test only. Predictions are not approved production routing.</p></main><script src="/classifier.js"></script><script src="/unified.js"></script></html>"""
JS="""const q=id=>document.getElementById(id);const show=(id,v)=>{let el=q(id);el.textContent=v;el.className=v==='Under review'?'review':v==='Classifier unavailable'?'error':''};document.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();let t=q('complaint').value; if(!t.trim()||t.trim().split(/\\s+/u).length>200){for(const id of ['baseline','candidate','e5'])show(id,'Enter 1–200 words');return;}q('submit').disabled=true;for(let m of ['baseline','candidate']){try{show(m,AwaazLab.classify(t,m).display)}catch{show(m,'Classifier unavailable')}}show('e5','Classifying…');try{const r=await fetch('/classify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:t})});const d=await r.json();show('e5',r.ok?d.display:'Classifier unavailable')}catch{show('e5','Classifier unavailable')}finally{q('submit').disabled=false}});"""
def server(root,port):
 import torch
 torch.set_num_threads(2)
 classify,policy,training=open_model(root/"checkpoint")
 baseline=(root/"classifier.js").read_bytes()
 lock=threading.Lock()
 class Handler(BaseHTTPRequestHandler):
  def log_message(self,*args):pass
  def send(self,status,body,ctype):
   b=body if isinstance(body,bytes) else body.encode()
   self.send_response(status);self.send_header("Content-Type",ctype);self.send_header("Content-Length",str(len(b)));self.send_header("Cache-Control","no-store");self.send_header("X-Content-Type-Options","nosniff");self.send_header("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");self.end_headers();self.wfile.write(b)
  def do_GET(self):
   if self.path=="/":self.send(200,PAGE,"text/html; charset=utf-8")
   elif self.path=="/classifier.js":self.send(200,baseline,"application/javascript; charset=utf-8")
   elif self.path=="/unified.js":self.send(200,JS,"application/javascript; charset=utf-8")
   else:self.send(404,"Not found","text/plain")
  def do_POST(self):
   if self.path!="/classify":self.send(404,"Not found","text/plain");return
   try:
    host=self.headers.get("Host","");origin=self.headers.get("Origin","")
    if host not in (f"127.0.0.1:{port}",f"localhost:{port}") or origin not in ("",f"http://{host}") or self.headers.get_content_type()!="application/json":raise ValueError("Invalid request")
    n=int(self.headers.get("Content-Length","0"))
    if not 0<n<=20000:raise ValueError("Invalid length")
    data=json.loads(self.rfile.read(n))
    with lock:d=classify(data["text"])
    self.send(200,json.dumps(d),"application/json")
   except (TypeError,ValueError,KeyError):self.send(400,json.dumps({"error":"Invalid complaint"}),"application/json")
   except Exception:self.send(503,json.dumps({"error":"Classifier unavailable"}),"application/json")
 print("Unified lab, checkpoint:",training["model"],"release gate:",policy["calibration_gate"],flush=True)
 return ThreadingHTTPServer(("127.0.0.1",port),Handler)
if __name__=="__main__":
 p=argparse.ArgumentParser();p.add_argument("--port",type=int,default=8766);a=p.parse_args();s=server(Path(__file__).resolve().parent,a.port);print(f"Open http://127.0.0.1:{a.port}",flush=True)
 if os.environ.get("AWAAZ_OPEN_BROWSER")=="1":
  import webbrowser
  webbrowser.open(f"http://127.0.0.1:{a.port}")
 s.serve_forever()
