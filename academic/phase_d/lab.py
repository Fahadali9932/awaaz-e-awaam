"""Root-only orchestration on ephemeral CI VM. No host uplink or external probes."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import pwd
import secrets
import select
import signal
import subprocess
import sys
import tempfile
import time

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
NAMES={"switch":"awlab-sw","server":"awlab-sv","client1":"awlab-c1","client2":"awlab-c2"}
IPS={"server":"10.77.0.10","client1":"10.77.0.21","client2":"10.77.0.22"}

def run(*args,**kwargs):
    return subprocess.run(args,check=True,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60,**kwargs).stdout
def ip(role,*args):return run("ip","-n",NAMES[role],*args)
def ns(role,*args):return ["ip","netns","exec",NAMES[role],*map(str,args)]
def stop(p,sig=signal.SIGTERM):
    if p is None:return
    if p.poll() is None:
        p.send_signal(sig)
        try:p.wait(timeout=15)
        except subprocess.TimeoutExpired:p.kill();p.wait()
    if p.stdout:p.stdout.close()
    if p.stderr:p.stderr.close()
def main():
    p=argparse.ArgumentParser();p.add_argument("--output",required=True);p.add_argument("--user",required=True);p.add_argument("--deno-dir",required=True);a=p.parse_args()
    if os.geteuid()!=0:raise RuntimeError("requires ephemeral CI root for network namespaces")
    user=pwd.getpwnam(a.user)
    if user.pw_uid==0:raise RuntimeError("service must run unprivileged")
    out=Path(a.output).resolve();out.mkdir(parents=True,exist_ok=True)
    env={"PATH":a.deno_dir+":/usr/sbin:/usr/bin:/sbin:/bin","HOME":user.pw_dir,"LANG":"C.UTF-8","PYTHONUNBUFFERED":"1"}
    def unpriv(role,*args):
        return ns(role,"setpriv","--reuid",user.pw_uid,"--regid",user.pw_gid,"--init-groups",sys.executable,*args)
    created=[];service=None;capture=None
    with tempfile.TemporaryDirectory(prefix="awaaz-lab-") as temp:
        td=Path(temp);os.chown(td,user.pw_uid,user.pw_gid)
        key=td/"key.pem";cert=td/"cert.pem";tokenfile=td/"token"
        token=secrets.token_hex(32);tokenfile.write_text(token)
        run("openssl","req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=10.77.0.10","-addext","subjectAltName=IP:10.77.0.10","-keyout",str(key),"-out",str(cert))
        for f in (tokenfile,key,cert):
            os.chown(f,user.pw_uid,user.pw_gid);f.chmod(0o600)
        try:
            for role,name in NAMES.items():
                run("ip","netns","add",name);created.append(name);ip(role,"link","set","lo","up")
            ip("switch","link","add","br0","type","bridge");ip("switch","link","set","br0","up")
            for i,(role,addr) in enumerate(IPS.items(),1):
                sw="sw"+str(i);peer="peer"+str(i)
                ip("switch","link","add",sw,"type","veth","peer","name",peer)
                ip("switch","link","set",peer,"netns",NAMES[role])
                ip("switch","link","set",sw,"master","br0");ip("switch","link","set",sw,"up")
                ip(role,"link","set",peer,"name","lab0")
                ip(role,"addr","add",addr+"/24","dev","lab0");ip(role,"link","set","lab0","up")
            topology={}
            for role in NAMES:
                topology[role]={"links":json.loads(ip(role,"-j","link","show")),"addresses":json.loads(ip(role,"-j","addr","show")),"routes":json.loads(ip(role,"-j","route","show"))}
                assert not any(r.get("dst")=="default" for r in topology[role]["routes"])
                if role!="switch":
                    assert {i["ifname"] for i in topology[role]["links"]}=={"lo","lab0"}
                    # Route lookup only; no external packets sent.
                    route=subprocess.run(["ip","-n",NAMES[role],"route","get","192.0.2.1"],capture_output=True,timeout=5)
                    assert route.returncode!=0
            assert {i["ifname"] for i in topology["switch"]["links"]}=={"lo","br0","sw1","sw2","sw3"}
            (out/"topology.json").write_text(json.dumps(topology,indent=2))
            pcap=out/"lab.pcap"
            capture=subprocess.Popen(ns("server","tcpdump","-i","lab0","-s","0","-U","-Z","root","-w",pcap,"arp or icmp or tcp"),stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
            # libpcap may emit optional RDMA configuration warnings before readiness.
            # Read unbuffered bytes until the actual interface-ready message arrives.
            deadline=time.monotonic()+10
            startup=b""
            while b"listening on lab0" not in startup:
                left=deadline-time.monotonic()
                if left<=0 or not select.select([capture.stderr],[],[],left)[0]:
                    raise RuntimeError("capture startup timeout: "+startup.decode(errors="replace"))
                chunk=os.read(capture.stderr.fileno(),4096)
                if not chunk:raise RuntimeError("capture exited: "+startup.decode(errors="replace"))
                startup+=chunk
                if len(startup)>16384:raise RuntimeError("capture startup output limit")
            service=subprocess.Popen(unpriv("server",HERE/"tls_service.py","--cert",cert,"--key",key,"--token-file",tokenfile),env=env,cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
            if not select.select([service.stdout],[],[],60)[0]:raise RuntimeError("service startup timeout")
            line=service.stdout.readline()
            if not line:raise RuntimeError("service failed: "+service.stderr.read().decode(errors="replace")[:2000])
            info=json.loads(line)
            assert info["address"]==IPS["server"] and info["port"]==8443 and len(set(info["workers"]))==4
            listeners=run(*ns("server","ss","-ltn"))
            assert "10.77.0.10:8443" in listeners and "0.0.0.0:8443" not in listeners and "[::]:8443" not in listeners
            (out/"listeners.txt").write_text(listeners)
            results=[]
            for role in ("client1","client2"):
                ip(role,"neigh","flush","dev","lab0")
                ip("server","neigh","flush","dev","lab0")
                ping=run(*ns(role,"ping","-c","2","-W","2",IPS["server"]))
                (out/(role+"-ping.txt")).write_text(ping)
                raw=run(*unpriv(role,HERE/"client.py","--cert",cert,"--token-file",tokenfile,"--client",IPS[role]),env=env,cwd=ROOT)
                result=json.loads(raw);assert result["client"]==IPS[role] and len(result["requests"])==16
                assert {r["worker_pid"] for r in result["requests"]}<=set(info["workers"])
                results.append(result)
            assert {r["worker_pid"] for c in results for r in c["requests"]}==set(info["workers"])
            print("PHASE_D_CLIENT_CHECKS",json.dumps({"successful_requests":sum(len(c["requests"]) for c in results),"checks":[c["checks"] for c in results]}),flush=True)
            stop(service);service=None
            # Packet delivery to libpcap can be buffered even with -U; drain before stop.
            time.sleep(1.5)
            capture.send_signal(signal.SIGINT)
            _,err=capture.communicate(timeout=15)
            if capture.returncode!=0:raise RuntimeError("capture failed")
            capture=None
            (out/"capture-log.txt").write_text((startup+err).decode(errors="replace"))
            assert pcap.stat().st_size>24
            # No secret or complaint plaintext may appear in evidence capture.
            data=pcap.read_bytes()
            assert token.encode() not in data and b"Bearer " not in data and b"road kharab" not in data
            assert b"PRIVATE KEY" not in data
            def packets(filter_expr,field="frame.number"):
                cmd=["tshark","-n","-r",str(pcap),"-d","tcp.port==8443,tls","-T","fields","-e",field]
                if filter_expr:cmd+=["-Y",filter_expr]
                return [x for x in run(*cmd).splitlines() if x.strip()]
            counts={label:len(packets(filt)) for label,filt in {
              "all":"","arp":"arp","icmp":"icmp","tcp":"tcp","syn":"tcp.flags.syn==1 && tcp.flags.ack==0","tls_client_hello":"tls.handshake.type==1","tls_server_hello":"tls.handshake.type==2","tls_application_data":"tls.record.content_type==23 || tls.record.opaque_type==23"}.items()}
            print("PHASE_D_PACKET_COUNTS",json.dumps(counts),flush=True)
            assert all(counts[k]>0 for k in counts),counts
            src=set(packets("ip","ip.src"));dst=set(packets("ip","ip.dst"))
            assert src|dst==set(IPS.values()),(src,dst)
            for role in ("client1","client2"):
                assert packets("ip.src=="+IPS[role]+" && tls.handshake.type==1")
                assert packets("ip.dst=="+IPS[role]+" && (tls.record.content_type==23 || tls.record.opaque_type==23)")
            table=run("tshark","-n","-r",str(pcap),"-d","tcp.port==8443,tls","-T","fields","-E","header=y","-E","separator=,","-e","frame.number","-e","frame.time_relative","-e","ip.src","-e","ip.dst","-e","tcp.srcport","-e","tcp.dstport","-e","_ws.col.Protocol","-e","frame.len")
            (out/"packet-metadata.csv").write_text(table)
            summary={"address_plan":IPS,"subnet":"10.77.0.0/24","switch":"isolated Linux bridge, no uplink or IP","transport":"HTTPS with certificate and IP validation","server_port":8443,"worker_pids":info["workers"],"clients":results,"successful_classifications":sum(len(r["requests"]) for r in results),"parity_mismatches":0,"network_security_checks_per_client":len(results[0]["checks"]),"no_default_route":True,"pcap_sha256":hashlib.sha256(data).hexdigest(),"packet_counts":counts,"capture_plaintext_secret_screen":"passed","deployment":False}
            (out/"summary.json").write_text(json.dumps(summary,indent=2))
            print("PHASE_D_SUMMARY",json.dumps({k:v for k,v in summary.items() if k!="clients"}),flush=True)
        finally:
            stop(service);stop(capture,signal.SIGINT)
            for name in reversed(created):
                # Kill only processes in lab-owned namespaces, then remove namespaces.
                r=subprocess.run(["ip","netns","pids",name],capture_output=True,text=True)
                for pid in r.stdout.split():
                    try:os.kill(int(pid),signal.SIGKILL)
                    except ProcessLookupError:pass
                subprocess.run(["ip","netns","del",name],check=False,capture_output=True)
            for f in out.iterdir():
                if f.is_file():os.chown(f,user.pw_uid,user.pw_gid);f.chmod(0o644)
            os.chown(out,user.pw_uid,user.pw_gid)
if __name__=="__main__":main()
