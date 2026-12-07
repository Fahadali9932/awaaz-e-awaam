"""Isolated TLS lab adapter: reuses verified Phase B workers and HTTP handler.
Never run on host network or with real citizen data.
"""
import argparse
import ipaddress
import json
import os
from pathlib import Path
import re
import signal
import socket
import ssl
import sys
import threading
from http.server import ThreadingHTTPServer

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/"phase_b"))
from server import Pool,Server,Handler

IP="10.77.0.10"
PORT=8443

def check_namespace():
    if {n for _,n in socket.if_nameindex()}!={"lo","lab0"}:
        raise RuntimeError("expected isolated two-interface lab namespace")
    routes=Path("/proc/net/route").read_text().splitlines()[1:]
    if any(r.split()[1]=="00000000" for r in routes):
        raise RuntimeError("default IPv4 route forbidden")
    # No IPv6 listener; lab has no uplink. Linux has a reject default IPv6 route.
    with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:
        s.bind((IP,0))

class TLSLabServer(Server):
    def __init__(self,pool,token,context):
        self.pool=pool;self.token=token;self.context=context
        self.slots=threading.BoundedSemaphore(32)
        ThreadingHTTPServer.__init__(self,(IP,PORT),Handler)
    def process_request_thread(self,request,address):
        conn=None
        try:
            request.settimeout(3)
            conn=self.context.wrap_socket(request,server_side=True)
            self.finish_request(conn,address)
        except (OSError,ValueError):
            pass
        finally:
            self.shutdown_request(conn if conn is not None else request)
            self.slots.release()
    def process_request(self,request,address):
        # No plaintext overload reply on a TLS endpoint.
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request);return
        try:ThreadingHTTPServer.process_request(self,request,address)
        except BaseException:
            self.slots.release();raise

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--cert",required=True);p.add_argument("--key",required=True);p.add_argument("--token-file",required=True)
    a=p.parse_args();check_namespace()
    token=Path(a.token_file).read_text().strip()
    if not re.fullmatch(r"[0-9a-f]{64}",token):raise SystemExit("invalid lab token")
    context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.minimum_version=ssl.TLSVersion.TLSv1_2
    context.load_cert_chain(a.cert,a.key)
    pool=Pool(4);server=None
    def stop(*_):raise SystemExit(0)
    signal.signal(signal.SIGTERM,stop);signal.signal(signal.SIGINT,stop)
    try:
        server=TLSLabServer(pool,token,context)
        print(json.dumps({"address":IP,"port":PORT,"workers":[w.p.pid for w in pool.workers]}),flush=True)
        server.serve_forever(poll_interval=.1)
    finally:
        if server:server.server_close()
        pool.close()
if __name__=="__main__":main()
