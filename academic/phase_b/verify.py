"""End-to-end tests and three-load benchmark; synthetic cases only."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
import math
import os
from pathlib import Path
import platform
import secrets
import select
import signal
import socket
import statistics
import subprocess
import sys
import threading
import time
import unittest

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
TEXTS=[
"Korangi mein transformer se chingari nikal rahi hai",
"bejli nhi aa rhi aur pani ki motor band hai",
"paani ki main line phat gayi hai",
"gas ka prshr bilkul kam hai",
"rood khrab hai aur khadday bohot gehre hain",
"kachrah ka dastbin overflow ho raha hai",
"bldng ki chath girne wali hai",
"gas leak nahi hai lekin gutter choke hai",
"road theek ho gayi hai magar bijli band hai",
"gutter ka dhakkan gayab hai aur bijli ka taar toot gaya hai",
"road kharab hai gas leak hai aur kachra jama hai",
"mujhe passport renewal karwana hai",
"please madad karein",
"bijlinahi aarahi iswajah se motar bnd hy",
"Karachi mein street light kharab hai",
"paani ki supply band hai aur gas ka pressure kam hai",
]
class Lab:
    def __init__(self,n):
        self.token=secrets.token_hex(32)
        self.p=subprocess.Popen([sys.executable,str(HERE/"server.py"),"--workers",str(n)],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env={**os.environ,"ACADEMIC_TOKEN":self.token},cwd=ROOT)
        try:
            if not select.select([self.p.stdout],[],[],60)[0]:raise RuntimeError("server did not start")
            self.info=json.loads(self.p.stdout.readline())
            self.port=self.info["port"]
            assert len(set(self.info["workers"]))==n
            assert self.info["pid"]==self.p.pid and self.p.pid not in self.info["workers"]
        except BaseException:
            self.close();raise
    def request(self,text=None,*,body=None,auth=True,path="/classify",method="POST",headers=None):
        if body is None:body=json.dumps({"text":text},ensure_ascii=False).encode()
        h={"Content-Type":"application/json"}
        if auth:h["Authorization"]="Bearer "+self.token
        if headers:h.update(headers)
        c=http.client.HTTPConnection("127.0.0.1",self.port,timeout=15)
        t=time.perf_counter()
        try:
            c.request(method,path,body=body,headers=h)
            r=c.getresponse();payload=r.read()
            return r.status,json.loads(payload) if payload else {},(time.perf_counter()-t)*1000
        finally:c.close()
    def raw(self,headers,body=b""):
        with socket.create_connection(("127.0.0.1",self.port),timeout=5) as s:
            s.sendall(headers+body);s.shutdown(socket.SHUT_WR)
            out=b""
            while True:
                chunk=s.recv(4096)
                if not chunk:break
                out+=chunk
            return int(out.split(b" ")[1])
    def close(self):
        if self.p.poll() is None:
            self.p.terminate()
            try:self.p.wait(timeout=15)
            except subprocess.TimeoutExpired:self.p.kill();self.p.wait()
        self.p.stdout.close()
    def __enter__(self):return self
    def __exit__(self,*_):self.close()

class SecurityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.lab=Lab(4)
    @classmethod
    def tearDownClass(cls):cls.lab.close()
    def test_unauthenticated(self):
        self.assertEqual(self.lab.request("road kharab",auth=False)[0],401)
        self.assertEqual(self.lab.request("road kharab",headers={"Authorization":"Bearer "+"0"*64})[0],401)
    def test_methods_path_type(self):
        self.assertEqual(self.lab.request("gas band",method="GET")[0],405)
        self.assertEqual(self.lab.request("gas band",path="/admin")[0],404)
        self.assertEqual(self.lab.request("gas band",headers={"Content-Type":"text/plain"})[0],415)
    def test_invalid_json_and_schema(self):
        for body in (b"{",b"[]",b'{"text":1}',b'{"text":"a","text":"b"}',b'{"text":"x","admin":true}',b'{"text":NaN}',b'{"text":"\\ud800"}',b'{"text":"\xff"}',b'{"text":"\\u202e"}',b'{"text":" "}',b'{"text":null}'):
            self.assertEqual(self.lab.request(body=body)[0],400)
    def test_size_and_word_bounds(self):
        self.assertEqual(self.lab.request("x"*8193)[0],400)
        self.assertEqual(self.lab.request("x "*201)[0],400)
        self.assertEqual(self.lab.request(body=b"x"*49153)[0],413)
    def test_http_framing(self):
        head=("POST /classify HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer "+self.lab.token+"\r\nContent-Type: application/json\r\n").encode()
        for extra in (b"Content-Length: 2\r\nContent-Length: 2\r\n",b"Content-Length: -1\r\n",b"Transfer-Encoding: chunked\r\nContent-Length: 2\r\n",b"Expect: 100-continue\r\nContent-Length: 2\r\n",b""):
            self.assertEqual(self.lab.raw(head+extra+b"\r\n",b"{}"),400)
    def test_privacy_and_injection_like_input(self):
        x="test@example.invalid <script>alert(1)</script> road kharab"
        code,d,_=self.lab.request(x)
        self.assertEqual(code,200)
        self.assertNotIn("example.invalid",json.dumps(d))
        self.assertNotIn("<script>",json.dumps(d))
        self.assertNotIn(self.lab.token,json.dumps(d))
    def test_process_isolation_and_concurrent_results(self):
        with ThreadPoolExecutor(max_workers=16) as pool:rs=list(pool.map(self.lab.request,TEXTS*4))
        self.assertTrue(all(c==200 for c,_,_ in rs))
        self.assertEqual({d["pid"] for _,d,_ in rs},set(self.lab.info["workers"]))
        for _,d,_ in rs:
            for k in ("decision","shadow"):
                self.assertLessEqual(len(d[k]["departments"]),2)
            self.assertEqual(d["agreement"],d["decision"]==d["shadow"])
    def test_worker_loss_fail_closed(self):
        with Lab(1) as lab:
            os.kill(lab.info["workers"][0],signal.SIGKILL)
            c,d,_=lab.request("road kharab")
            self.assertEqual(c,503)
            self.assertNotIn("decision",d)
            c,d,_=lab.request("gas band")
            self.assertEqual(c,503)
            self.assertNotIn("decision",d)
    def test_no_network_listener_on_external_interface(self):
        # Linux kernel socket table: verify server's port is bound to 127.0.0.1 only.
        rows=Path("/proc/net/tcp").read_text().splitlines()[1:]
        matches=[r.split()[1].split(":")[0] for r in rows if r.split()[1].endswith(":%04X"%self.lab.port) and r.split()[3]=="0A"]
        self.assertEqual(matches,["0100007F"])

def oracle():
    # Direct Deno invocation, separate from HTTP/worker protocol.
    p=subprocess.run(["deno","run","--no-config","--no-prompt","--cached-only",str(HERE/"oracle.ts")],input=json.dumps(TEXTS).encode(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,cwd=ROOT,timeout=90,check=True)
    return dict(zip(TEXTS,json.loads(p.stdout),strict=True))

def proc_snapshot(pids):
    ticks=0;rss=0
    for pid in pids:
        try:
            tail=Path("/proc/%d/stat"%pid).read_text().rsplit(")",1)[1].split()
            ticks+=int(tail[11])+int(tail[12])
            rss+=int(Path("/proc/%d/statm"%pid).read_text().split()[1])*os.sysconf("SC_PAGE_SIZE")
        except (FileNotFoundError,ProcessLookupError):raise RuntimeError("process disappeared")
    return ticks,rss

def quantile(xs,p):
    return sorted(xs)[max(0,math.ceil(len(xs)*p)-1)]

def profile(lab,clients,expected,n=240):
    seq=(TEXTS*((n+len(TEXTS)-1)//len(TEXTS)))[:n]
    pids=[lab.info["pid"],*lab.info["workers"]]
    # Warm all workers before timed run.
    with ThreadPoolExecutor(max_workers=len(lab.info["workers"])) as pool:
        for c,d,_ in pool.map(lab.request,TEXTS*2):assert c==200
    start_ticks,rss=proc_snapshot(pids);peak=[rss];stop=threading.Event()
    def sample():
        while not stop.wait(.025):
            _,v=proc_snapshot(pids);peak[0]=max(peak[0],v)
    sampler=threading.Thread(target=sample);sampler.start()
    t=time.perf_counter()
    try:
        with ThreadPoolExecutor(max_workers=clients) as pool:results=list(pool.map(lab.request,seq))
    finally:
        elapsed=time.perf_counter()-t;stop.set();sampler.join()
    end_ticks,end_rss=proc_snapshot(pids);peak[0]=max(peak[0],end_rss)
    good=[(x,d,ms) for x,(c,d,ms) in zip(seq,results) if c==200]
    errors=n-len(good)
    mismatch=sum(d["decision"]!=expected[x] for x,d,_ in good)
    assert errors==0,(clients,errors)
    assert mismatch==0,(clients,mismatch)
    used={d["pid"] for _,d,_ in good}
    if clients>=len(lab.info["workers"]):assert used==set(lab.info["workers"]),used
    lat=[ms for _,_,ms in good];inf=[d["original_ms"] for _,d,_ in good];shadow=[d["shadow_ms"] for _,d,_ in good];fst=[d["fst_ms"] for _,d,_ in good]
    cpu_s=(end_ticks-start_ticks)/os.sysconf("SC_CLK_TCK")
    return {"workers":len(lab.info["workers"]),"concurrent_clients":clients,"requests":n,"successes":len(good),"errors":errors,"parity_mismatches":mismatch,"worker_pids":sorted(used),"elapsed_s":elapsed,"throughput_rps":n/elapsed,"latency_ms":{"p50":quantile(lat,.5),"p95":quantile(lat,.95),"p99":quantile(lat,.99),"mean":statistics.mean(lat)},"original_inference_ms":{"mean":statistics.mean(inf),"p95":quantile(inf,.95)},"fst_ms_mean":statistics.mean(fst),"shadow_ms_mean_all_requests":statistics.mean(shadow),"shadow_changed":sum(d["changed"] for _,d,_ in good),"shadow_disagreement":sum(not d["agreement"] for _,d,_ in good),"cpu_seconds":cpu_s,"cpu_percent_one_core_basis":100*cpu_s/elapsed,"aggregate_rss_peak_mib":peak[0]/1048576}

def main():
    p=argparse.ArgumentParser();p.add_argument("output");a=p.parse_args()
    expected=oracle()
    rows=[]
    for workers in (1,4):
        with Lab(workers) as lab:
            for clients in (1,8,24):
                row=profile(lab,clients,expected);rows.append(row);print("PHASE_B_LOAD",json.dumps(row),flush=True)
    result={"platform":platform.platform(),"cpu_count":os.cpu_count(),"cpu_affinity":len(os.sched_getaffinity(0)),"deno_version":subprocess.check_output(["deno","--version"],text=True),"python_version":sys.version,"workload":"16 synthetic fixed complaints repeated, original decision plus conditional FST shadow inference; direct draft-assessment oracle; no real citizen data","results":rows,"deployment":False}
    Path(a.output).write_text(json.dumps(result,indent=2))
    print("PHASE_B_SUMMARY",json.dumps({"requests":sum(r["requests"] for r in rows),"errors":sum(r["errors"] for r in rows),"parity_mismatches":sum(r["parity_mismatches"] for r in rows),"loads":[1,8,24],"worker_configs":[1,4]}),flush=True)
if __name__=="__main__":main()
