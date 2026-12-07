"""Loopback-only academic HTTP service with bounded, independent Deno processes."""
import argparse
import hmac
import json
import os
from pathlib import Path
import queue
import re
import secrets
import select
import signal
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"academic/phase_a"))
from automata import normalize, check_text

MAX_BODY=49152
MAX_IPC=262144
TIMEOUT=10
DEPTS={"kmc","kwsc","kelectric","ssgc","sswmb","sbca"}

def strict_json(data):
    def pairs(items):
        d={}
        for k,v in items:
            if k in d:raise ValueError("duplicate key")
            d[k]=v
        return d
    return json.loads(data,object_pairs_hook=pairs,parse_constant=lambda _: (_ for _ in ()).throw(ValueError("invalid constant")))

class Worker:
    def __init__(self):
        self.p=subprocess.Popen(["deno","run","--no-config","--no-prompt","--cached-only",str(Path(__file__).with_name("worker.ts"))],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,bufsize=0,env={k:v for k,v in os.environ.items() if k in {"PATH","HOME","DENO_DIR","TMPDIR"}})
        self.buf=b""
        try:
            os.set_blocking(self.p.stdin.fileno(),False)
            os.set_blocking(self.p.stdout.fileno(),False)
            if self.read(time.monotonic()+30)!={"ready":True,"pid":self.p.pid}:raise RuntimeError("worker startup")
        except BaseException:
            self.close()
            raise
    def read(self,deadline):
        while b"\n" not in self.buf:
            left=deadline-time.monotonic()
            if left<=0 or not select.select([self.p.stdout],[],[],left)[0]:raise TimeoutError
            part=os.read(self.p.stdout.fileno(),8192)
            if not part:raise RuntimeError("worker exited")
            self.buf+=part
            if len(self.buf)>MAX_IPC:raise RuntimeError("IPC limit")
        line,self.buf=self.buf.split(b"\n",1)
        return strict_json(line)
    def classify(self,text,normalized):
        deadline=time.monotonic()+TIMEOUT
        data=json.dumps({"text":text,"normalized":normalized},ensure_ascii=False).encode()+b"\n"
        if len(data)>MAX_IPC:raise ValueError("IPC limit")
        while data:
            left=deadline-time.monotonic()
            if left<=0 or not select.select([],[self.p.stdin],[],left)[1]:raise TimeoutError
            n=os.write(self.p.stdin.fileno(),data);data=data[n:]
        r=self.read(deadline)
        if not isinstance(r,dict) or r.get("pid")!=self.p.pid or set(r)!={"pid","decision","shadow","changed","agreement","original_ms","shadow_ms"}:raise RuntimeError("worker response")
        for d in (r["decision"],r["shadow"]):
            if set(d)!={"state","departments","reason"} or d["state"] not in {"ready","invalid","ask","review"} or not isinstance(d["departments"],list) or len(d["departments"])>2 or not set(d["departments"])<=DEPTS or (d["state"]=="ready")!=bool(d["departments"]):raise RuntimeError("worker routing contract")
        return r
    def close(self):
        if self.p.poll() is None:
            self.p.kill()
        self.p.wait(timeout=5)
        self.p.stdin.close();self.p.stdout.close()

class Pool:
    def __init__(self,n):
        self.workers=[];self.free=queue.Queue(n)
        try:
            for _ in range(n):
                w=Worker();self.workers.append(w);self.free.put(w)
        except BaseException:
            self.close();raise
    def classify(self,text,normalized):
        try:w=self.free.get(timeout=2)
        except queue.Empty:raise TimeoutError
        try:
            r=w.classify(text,normalized)
        except Exception:
            w.close() # failed worker is permanently quarantined, never returns stale responses
            raise
        else:
            self.free.put(w);return r
    def close(self):
        for w in self.workers:
            if not w.p.stdin.closed:w.close()

class Server(ThreadingHTTPServer):
    daemon_threads=True
    request_queue_size=64
    allow_reuse_address=False
    def __init__(self,pool,token,port):
        self.pool=pool;self.token=token;self.slots=threading.BoundedSemaphore(32)
        super().__init__(("127.0.0.1",port),Handler)
    def process_request(self,request,address):
        if not self.slots.acquire(blocking=False):
            try:
                request.settimeout(.2)
                request.sendall(b"HTTP/1.0 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
            except OSError:pass
            self.shutdown_request(request);return
        try:super().process_request(request,address)
        except BaseException:
            self.slots.release();raise
    def process_request_thread(self,request,address):
        try:super().process_request_thread(request,address)
        finally:self.slots.release()
    def handle_error(self,request,address):
        pass # no untrusted text or stack trace in logs

class Handler(BaseHTTPRequestHandler):
    protocol_version="HTTP/1.0"
    server_version="AcademicClassifier"
    sys_version=""
    def setup(self):
        self.request.settimeout(3);super().setup()
    def log_message(self,*args):pass
    def reply(self,status,data):
        self.close_connection=True
        body=json.dumps(data,separators=(",",":"),allow_nan=False).encode()
        self.send_response(status)
        for k,v in (("Content-Type","application/json"),("Content-Length",str(len(body))),("Cache-Control","no-store"),("X-Content-Type-Options","nosniff"),("Connection","close")):self.send_header(k,v)
        self.end_headers();self.wfile.write(body)
    def do_POST(self):
        self.close_connection=True
        try:
            if self.path!="/classify":return self.reply(404,{"error":"NOT_FOUND"})
            auth=self.headers.get_all("Authorization",[])
            if len(auth)!=1 or not hmac.compare_digest(auth[0].encode("utf-8"),("Bearer "+self.server.token).encode()):return self.reply(401,{"error":"UNAUTHORIZED"})
            if self.headers.get_all("Transfer-Encoding") or self.headers.get_all("Expect"):return self.reply(400,{"error":"UNSUPPORTED_FRAMING"})
            types=self.headers.get_all("Content-Type",[])
            if types!=["application/json"]:return self.reply(415,{"error":"CONTENT_TYPE"})
            lengths=self.headers.get_all("Content-Length",[])
            if len(lengths)!=1 or not re.fullmatch(r"[0-9]{1,5}",lengths[0]):return self.reply(400,{"error":"INVALID_LENGTH"})
            n=int(lengths[0])
            if n>MAX_BODY:return self.reply(413,{"error":"BODY_LIMIT"})
            data=self.rfile.read(n)
            if len(data)!=n:return self.reply(400,{"error":"INCOMPLETE_BODY"})
            try:
                o=strict_json(data.decode("utf-8"))
                if not isinstance(o,dict) or set(o)!={"text"}:raise ValueError
                text=o["text"];check_text(text)
                if not text.strip() or len(text.split())>200:raise ValueError
                t=time.perf_counter();normalized=normalize(text);fst_ms=(time.perf_counter()-t)*1000
            except (ValueError,TypeError,UnicodeError,RecursionError):
                return self.reply(400,{"error":"INVALID_INPUT"})
            try:r=self.server.pool.classify(text,normalized)
            except TimeoutError:return self.reply(503,{"error":"WORKER_TIMEOUT"})
            except Exception:return self.reply(503,{"error":"WORKER_UNAVAILABLE"})
            return self.reply(200,{**r,"fst_ms":fst_ms})
        except (OSError,TimeoutError):return
    def do_GET(self):self.reply(405,{"error":"METHOD"})
    do_PUT=do_DELETE=do_PATCH=do_OPTIONS=do_HEAD=do_GET
    def send_error(self,code,message=None,explain=None):
        self.reply(code,{"error":"HTTP_ERROR"})

def main():
    p=argparse.ArgumentParser();p.add_argument("--port",type=int,default=0);p.add_argument("--workers",type=int,choices=[1,2,3,4],default=4);a=p.parse_args()
    token=os.environ.get("ACADEMIC_TOKEN","")
    if not re.fullmatch(r"[0-9a-f]{64}",token):raise SystemExit("Set ACADEMIC_TOKEN to a random 32-byte hex secret")
    pool=Pool(a.workers)
    server=None
    def stop(*_):raise SystemExit(0)
    signal.signal(signal.SIGTERM,stop);signal.signal(signal.SIGINT,stop)
    try:
        server=Server(pool,token,a.port)
        print(json.dumps({"port":server.server_port,"pid":os.getpid(),"workers":[w.p.pid for w in pool.workers]}),flush=True)
        server.serve_forever(poll_interval=.1)
    finally:
        if server:server.server_close()
        pool.close()
if __name__=="__main__":main()
