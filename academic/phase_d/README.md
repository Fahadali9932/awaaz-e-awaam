# Phase D — Computer Networks

## Network and IP address plan
Implemented using Linux network namespaces, virtual Ethernet pairs and a real Linux Ethernet bridge on an ephemeral CI VM, not a fabricated capture or a drawing alone. The topology has no host-network link, gateway, NAT or default route. Only synthetic data may enter it.

| Device | Namespace | Interface | IPv4 | Mask |
|---|---|---|---|---|
| Classifier server | awlab-sv | lab0 | 10.77.0.10 | /24 (255.255.255.0) |
| Client 1 | awlab-c1 | lab0 | 10.77.0.21 | /24 |
| Client 2 | awlab-c2 | lab0 | 10.77.0.22 | /24 |
| Layer-2 switch | awlab-sw | br0, sw1–sw3 | none | n/a |

Network: 10.77.0.0/24; broadcast: 10.77.0.255; usable hosts .1–.254. No gateway/DNS needed for private IP-based testing. Each endpoint has its own loopback device. Bridge has no uplink. This is the academic lab network, not the public website's hosting network.

```
client1 .21 -- veth -- sw2  |
                            | br0 (L2) -- sw1 -- veth -- server .10:8443
client2 .22 -- veth -- sw3  |
```

## Service and protocols
Phase B's real classifier worker pool and HTTP handler reused unchanged. A separate unprivileged TLS lab adapter binds only 10.77.0.10:8443 inside the isolated namespace. TLS 1.2 minimum, IP SAN certificate, pinned ephemeral lab certificate trust, random 32-byte bearer token, bounded handlers and request limits. TLS wrapping occurs inside the bounded handler thread; no plaintext overload response. Private key and token are temporary files with restrictive permissions, never uploaded; no TLS session-key log. This self-signed lab trust setup is not a public deployment certificate strategy.

## Evidence and tests
- Actual ARP resolution, ICMP echo and TCP connections to the lab server.
- Capture with tcpdump on server lab0 only, then parse with tshark: Ethernet/IP/TCP, TLS client/server hello and encrypted application records. No application plaintext/decryption keys in the PCAP.
- Two separate clients, 16 synthetic complaint requests each; direct frozen classifier parity and four actual worker PIDs. Client-side status, TLS version, cipher and latency are separately recorded, because HTTPS payloads are encrypted.
- Per client: missing/incorrect token, oversized input, unknown path, untrusted certificate, wrong host identity, closed ports 80/443/8765, plaintext HTTP rejection.
- Confirm exact interface topology and no default route; route lookup for documentation address fails without sending traffic. Only the lab IPs may appear in captured IPv4 traffic. Scan PCAP for ephemeral token and selected synthetic plaintext. No real user traffic.
- Delete only namespaces created by this lab, kill their remaining processes, delete temporary secrets. Phase A/B tests rerun, Phase C parser tests and source/model hashes verified. Full application CI remains separate.
- Packet counts, measured timings and capture checks are results only after CI succeeds. This tests the isolated lab, not the security of the public production website. No external scans or live submissions.

## Reproduction
Use an ephemeral Linux VM with sudo, iproute2, ping, OpenSSL, tcpdump, tshark, Python 3.11 and Deno 2.2.12. Run the dedicated GitHub Actions workflow academic-phase-d.yml. Do not run the root orchestration on a shared host; it creates and removes named network namespaces. It refuses root service identity and refuses any existing conflicting namespace.

Artifacts: actual lab.pcap (open in Wireshark), packet-metadata.csv, topology.json, listeners.txt, two ping transcripts, capture-log.txt and summary.json with hash and observed assertions. The packet capture is of generated test traffic only, and TLS prevents readable complaint content and credential transmission in the artifact. Phase E must document these limitations and incorporate the actual evidence. No changes to live production.
