"""Run synthetic client checks in a dedicated private network namespace."""
import argparse
import http.client
import json
from pathlib import Path
import socket
import ssl
import sys
import time
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/"phase_b"))
from verify import TEXTS,oracle

def request(context,token,text,auth=True,path="/classify"):
    c=http.client.HTTPSConnection("10.77.0.10",8443,context=context,timeout=10)
    headers={"Content-Type":"application/json"}
    if auth:headers["Authorization"]="Bearer "+token
    try:
        start=time.perf_counter()
        c.connect()
        version=c.sock.version()
        cipher=c.sock.cipher()[0]
        c.request("POST",path,body=json.dumps({"text":text}).encode(),headers=headers)
        r=c.getresponse();d=json.loads(r.read())
        return r.status,d,version,cipher,(time.perf_counter()-start)*1000
    finally:c.close()

def main():
    p=argparse.ArgumentParser();p.add_argument("--cert",required=True);p.add_argument("--token-file",required=True);p.add_argument("--client",required=True);a=p.parse_args()
    assert {n for _,n in socket.if_nameindex()}=={"lo","lab0"}
    assert a.client in {"10.77.0.21","10.77.0.22"}
    token=Path(a.token_file).read_text().strip()
    ctx=ssl.create_default_context(cafile=a.cert);ctx.minimum_version=ssl.TLSVersion.TLSv1_2
    expected=oracle();rows=[]
    for i,text in enumerate(TEXTS):
        status,d,version,cipher,ms=request(ctx,token,text)
        assert status==200 and d["decision"]==expected[text]
        assert len(d["decision"]["departments"])<=2 and token not in json.dumps(d)
        assert version in {"TLSv1.2","TLSv1.3"}
        rows.append({"case":i,"status":status,"parity":True,"worker_pid":d["pid"],"tls":version,"cipher":cipher,"elapsed_ms":ms})
    checks={}
    for label,secret,auth,text,path,expected_status in [
        ("missing_token",token,False,"road kharab","/classify",401),
        ("wrong_token","0"*64,True,"road kharab","/classify",401),
        ("oversized",token,True,"x"*8193,"/classify",400),
        ("unknown_path",token,True,"road kharab","/admin",404),
    ]:
        status,*_=request(ctx,secret,text,auth,path);assert status==expected_status;checks[label]=status
    try:
        request(ssl.create_default_context(),token,"road kharab")
    except ssl.SSLCertVerificationError:checks["untrusted_certificate"]="rejected"
    else:raise AssertionError("untrusted cert accepted")
    try:
        with socket.create_connection(("10.77.0.10",8443),timeout=3) as sock:
            with ctx.wrap_socket(sock,server_hostname="wrong.invalid"):pass
    except ssl.SSLCertVerificationError:checks["hostname_mismatch"]="rejected"
    else:raise AssertionError("wrong identity accepted")
    for port in (80,443,8765):
        try:
            with socket.create_connection(("10.77.0.10",port),timeout=2):pass
        except OSError:checks["closed_port_"+str(port)]="rejected"
        else:raise AssertionError("unexpected listener")
    # Plain HTTP is not accepted on the TLS-only endpoint.
    try:
        with socket.create_connection(("10.77.0.10",8443),timeout=3) as sock:
            sock.sendall(b"GET /classify HTTP/1.0\r\n\r\n")
            data=sock.recv(1024)
            assert not data.startswith(b"HTTP/")
    except (ConnectionResetError,BrokenPipeError):pass
    checks["plaintext_http"]="rejected"
    print(json.dumps({"client":a.client,"requests":rows,"checks":checks},indent=2))
if __name__=="__main__":main()
