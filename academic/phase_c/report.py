"""Validate computational cost and parse real Cachegrind output.
No extrapolation of simulator cycles to production response time.
"""
import json,sys,statistics,math,unittest
from pathlib import Path

def parse_cachegrind(path):
    events=None; current=None; sums=None
    for line in Path(path).read_text().splitlines():
        if line.startswith("events:"):
            events=line.split()[1:];sums=dict.fromkeys(events,0)
        elif line.startswith("fn="):
            current=line[3:].strip()
        elif current=="score_kernel" and line and (line[0].isdigit() or line[0] in "+-*"):
            cols=line.split()
            if len(cols)>1:
                if len(cols)>len(events)+1:raise ValueError("unexpected event format")
                for e,v in zip(events,cols[1:]):
                    sums[e]+=int(v)
    if not sums or not sums.get("Ir") or not sums.get("Dr"):raise ValueError("missing kernel simulator data")
    return sums

def report(directory):
    d=Path(directory)
    p=json.loads((d/"deno-profile.json").read_text())
    native=json.loads((d/"native.json").read_text())
    sim=json.loads((d/"simulated-native.json").read_text())
    dims=p["dimensions"];f,k,n,departments=(dims[x] for x in ("features","folds","cases","departments"))
    assert (native["features"],native["folds"],native["cases"])==(f,k,n)
    assert (sim["features"],sim["folds"],sim["cases"])==(f,k,n)
    assert departments==6 and len(p["rows"])==len(native["rows"])==len(sim["rows"])==n
    assert native["max_probability_error"]<=1e-10 and sim["max_probability_error"]<=1e-10
    for a,b,c in zip(p["rows"],native["rows"],sim["rows"]):
        z=a["nonzero"]
        assert a["id"]==b["id"]==c["id"] and z==b["nonzero"]==c["nonzero"]
        assert 0<=z<=f
        assert a["feature_scans"]==f*k and a["multiply_add_pairs"]==z*k and a["sigmoid_calls"]==k
        assert a["coefficient_payload_bytes"]==8*f*k and a["feature_vector_bytes"]==8*f
        assert all(math.isfinite(a[q]["p50_ms"]) and a[q]["p50_ms"]>=0 for q in ("feature_extraction","raw_kernel","full_draft"))
        assert math.isfinite(b["mean_ms"]) and b["mean_ms"]>0
    result={}
    for label in ("small","large"):
        data=parse_cachegrind(d/("cache-"+label+".out"))
        assert data["D1mr"]<=data["Dr"] and data["DLmr"]<=data["D1mr"]
        assert data["I1mr"]<=data["Ir"]
        if "Bc" in data:assert data["Bcm"]<=data["Bc"]
        result[label]={"events_in_score_kernel":data,"per_kernel_call":{e:v/sim["kernel_calls"] for e,v in data.items()},"l1_data_read_miss_rate":data["D1mr"]/data["Dr"],"ll_data_read_miss_rate":data["DLmr"]/data["Dr"]}
    # Predict native timing using source-level density. Train on first 12 cases;
    # held-out longer inputs 12–17. Coefficients fitted to measured native timings
    # only after source-level counts were derived. No claim of CPU cycle measurement.
    x=[r["nonzero"] for r in p["rows"]];y=[r["mean_ms"] for r in native["rows"]]
    train=12;xm=statistics.mean(x[:train]);ym=statistics.mean(y[:train])
    denom=sum((z-xm)**2 for z in x[:train])
    slope=max(0,sum((x[i]-xm)*(y[i]-ym) for i in range(train))/denom) if denom else 0
    intercept=max(0,ym-slope*xm)
    held=[{"id":i,"predicted_ms":intercept+slope*x[i],"measured_ms":y[i],"absolute_error_ms":abs(intercept+slope*x[i]-y[i])} for i in range(train,n)]
    summary={"dimensions":dims,"source_cost":{"feature_scans_per_raw_inference":f*k,"coefficient_payload_bytes":f*k*8,"dense_feature_bytes":f*8,"nonzero_multiply_add_range":[min(x)*k,max(x)*k],"sigmoid_calls":k},"native_max_probability_error":native["max_probability_error"],"cachegrind":result,"native_timing_prediction":{"fit_cases":list(range(train)),"held_out":held,"intercept_ms":intercept,"slope_ms_per_nonzero":slope,"heldout_mae_ms":statistics.mean(r["absolute_error_ms"] for r in held),"heldout_mape_percent":statistics.mean(r["absolute_error_ms"]/r["measured_ms"] for r in held)*100},"deno_mean_case_p50_ms":{q:statistics.mean(r[q]["p50_ms"] for r in p["rows"]) for q in ("feature_extraction","raw_kernel","full_draft")},"native_mean_case_ms":statistics.mean(y),"limitations":"Cachegrind native kernel only; simulated cache events, not measured CPU cycles. Timing model fitted to 12 short synthetic cases and tested on 6 longer cases; error reported, not guaranteed accuracy. Full Deno measurement includes relation and clause analysis but excludes HTTP/FST. Memory payload not RSS.","deployment":False}
    (d/"summary.json").write_text(json.dumps(summary,indent=2))
    print("PHASE_C_SUMMARY",json.dumps(summary),flush=True)

class Tests(unittest.TestCase):
    def test_parser(self):
        import tempfile
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/"cg";p.write_text("events: Ir Dr D1mr DLmr\nfn=other\n1 99 99 99 99\nfn=score_kernel\n1 20 10 2 1\n2 30 12 3 1\nfn=other\n3 100\n")
            self.assertEqual(parse_cachegrind(p),{"Ir":50,"Dr":22,"D1mr":5,"DLmr":2})
    def test_missing_kernel(self):
        import tempfile
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/"cg";p.write_text("events: Ir Dr\nfn=other\n1 5 2\n")
            with self.assertRaises(ValueError):parse_cachegrind(p)
if __name__=="__main__":report(sys.argv[1])
