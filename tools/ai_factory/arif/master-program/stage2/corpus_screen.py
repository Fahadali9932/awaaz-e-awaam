"""Research-only corpus inspection. No public raw text, no training and no automatic admission."""
import csv,io,json,re,hashlib,collections,zipfile,urllib.request,unicodedata
from pathlib import Path
OUT=Path("master-stage2ab-output");OUT.mkdir(exist_ok=True)
MAX=30*1024*1024
PII=re.compile(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{5}[- ]?\d{7}[- ]?\d\b|(?:\+?92[- ]?|0)3\d{2}[- ]?\d{7}\b|https?://|www\.|\b\d{8,}\b",re.I)
# Conservative lexical diagnostics only. Never a destructive normalizer.
VOCAB={"negation":["nahi","nahin","nhi","nai","nhin","nahee"],"water":["pani","paani","pane"],"electricity":["bijli","bijlee","bijly"],"garbage":["kachra","kachraa","kachrey","kachray","koora","kooda"],"road":["sarak","sadak","sarrak"],"gas":["gas","gaas"],"problem":["masla","maslah","msla","maslay"],"cause":["wajah","waja","wja","wajha"],"resolved":["theek","thik","thek"],"uncertainty":["shayad","shaid","shaayad"],"request":["meherbani","mehrbani","meharbani"],"anger":["bakwas","bakwaas","bekar","bekaar"]}
def fetch(url,limit=MAX):
 req=urllib.request.Request(url,headers={"User-Agent":"Awaaz-research-corpus-audit/1.0"})
 with urllib.request.urlopen(req,timeout=45) as r:
  if int(r.headers.get("Content-Length","0"))>limit:raise ValueError("download exceeds bounded free-compute budget")
  data=r.read(limit+1)
 if len(data)>limit:raise ValueError("download exceeds limit")
 return data
def norm(s):return unicodedata.normalize("NFKC",s).casefold().strip()
def stats(texts):
 c=collections.Counter();lengths=collections.Counter();seen=set();n=0;pii=0;nonlatin=0;dups=0;punct=0;kept=0
 for raw in texts:
  t=norm(str(raw));n+=1
  if PII.search(t):pii+=1;continue
  if not t:continue
  if not re.search("[a-z]",t):nonlatin+=1;continue
  h=hashlib.sha256(t.encode()).digest()
  if h in seen:dups+=1;continue
  seen.add(h);kept+=1;ts=re.findall(r"[a-z]+",t);c.update(ts);punct+=bool(re.search(r"[.!?,;]",t))
  k=len(ts);lengths["1-10" if k<=10 else "11-25" if k<=25 else "26-50" if k<=50 else "51-100" if k<=100 else "101+"]=lengths["1-10" if k<=10 else "11-25" if k<=25 else "26-50" if k<=50 else "51-100" if k<=100 else "101+"]+1
 return {"inspected":n,"unique_screened":kept,"pii_like_excluded":pii,"no_latin_excluded":nonlatin,"duplicates_excluded":dups,"lengths":dict(lengths),"punctuated":punct,"unique_latin_tokens":len(c),"predeclared_word_counts":{k:{w:c[w] for w in v} for k,v in VOCAB.items()},"limitations":"Regex does not detect all names/addresses or prove language or privacy. Raw text not retained; no source admitted."}
def zip_members(b):
 z=zipfile.ZipFile(io.BytesIO(b))
 for i in z.infolist():
  if i.is_dir() or i.file_size>MAX or not i.filename.lower().endswith((".csv",".tsv",".txt",".xlsx")):continue
  yield i.filename,z.read(i)
def text_rows(name,b):
 if name.lower().endswith(".xlsx"):
  import openpyxl
  w=openpyxl.load_workbook(io.BytesIO(b),read_only=True,data_only=True)
  for sh in w:
   for r in sh.iter_rows(values_only=True):yield [str(x or "") for x in r]
 else:
  t=b.decode("utf-8-sig",errors="replace")
  dialect="\t" if name.endswith(".tsv") else ","
  yield from csv.reader(io.StringIO(t),delimiter=dialect)
def inspect_zip(label,url):
 b=fetch(url);files=[]
 for n,data in zip_members(b):
  if n.lower().endswith(".txt") and "readme" in n.lower():continue
  # For survey corpora select longest field with Latin text, not IDs/labels.
  # Column inference is a diagnostic, not authorized ingestion.
  a=list(text_rows(n,data));texts=[max((x for x in r if re.search("[A-Za-z]",x)),key=len,default="") for r in a]
  files.append({"file":n,"rows":len(a),"sha256":hashlib.sha256(data).hexdigest(),"stats":stats(texts)})
 return {"status":"screened_diagnostic" if files else "blocked_no_supported_files","source":url,"archive_sha256":hashlib.sha256(b).hexdigest(),"bytes":len(b),"files":files,"admitted":False}
def mendeley():
 api="https://api.mendeley.com/datasets/v5jfhsvtmd/versions/5/files"
 # Public dataset endpoint may require auth. Never request credentials or bypass.
 try:meta=json.loads(fetch(api,2*1024*1024))
 except Exception:
  api="https://data.mendeley.com/public-api/datasets/v5jfhsvtmd/files?version=5";meta=json.loads(fetch(api,2*1024*1024))
 items=meta if isinstance(meta,list) else meta.get("files",meta.get("items",[]))
 result=[]
 for f in items:
  name=f.get("filename",f.get("name",""));link=f.get("content_details",{}).get("download_url") or f.get("download_url")
  if not link or not name.lower().endswith((".xlsx",".csv",".tsv")):continue
  # Only spelling files; avoid raw review text; restrict URL host.
  if not re.search("word|varia|spell|lexic|vocab",name,re.I):continue
  if not link.startswith("https://") or not re.search(r"^https://(?:[^/]+\.)?(?:mendeley\.com|elsevier\.com)/",link):continue
  b=fetch(link);a=list(text_rows(name,b));header=a[0] if a else []
  indexes=[i for i,x in enumerate(header) if re.search(r"var.?[1-5]|common",x,re.I)]
  if not indexes:result.append({"file":name,"status":"unrecognized_schema"});continue
  counts=collections.Counter();groups=0;quarantine=0
  for r in a[1:]:
   vals={norm(r[i]) for i in indexes if i<len(r) and r[i].strip()}
   if not vals:continue
   if any(PII.search(v) or not re.fullmatch("[a-z '-]{1,40}",v) for v in vals):quarantine+=1;continue
   groups+=1
   for k,words in VOCAB.items():
    if vals.intersection(words):counts[k]+=1
  result.append({"file":name,"sha256":hashlib.sha256(b).hexdigest(),"rows":len(a)-1,"screened_groups":groups,"quarantined_groups":quarantine,"target_group_hits":dict(counts),"status":"screened_diagnostic","license":"CC BY 4.0"})
 return {"status":"screened_diagnostic" if any(x["status"]=="screened_diagnostic" for x in result) else "blocked_no_verified_lexicon","api":api,"files":result,"admitted":False}
def run():
 sources={"uci458":lambda:inspect_zip("uci458","https://archive.ics.uci.edu/static/public/458/roman+urdu+data+set.zip"),"uci854":lambda:inspect_zip("uci854","https://archive.ics.uci.edu/static/public/854/roman+urdu+sentiment+analysis+dataset+rusad.zip"),"ruwv_nsr":mendeley}
 reports={}
 for name,fn in sources.items():
  try:reports[name]=fn()
  except Exception as e:reports[name]={"status":"blocked","reason":type(e).__name__+": "+str(e)[:180],"admitted":False}
  print("CORPUS_SCREEN",name,json.dumps(reports[name],ensure_ascii=True),flush=True)
 reports["dakshina"]={"status":"metadata_only","source":"https://github.com/google-research-datasets/dakshina","license":"CC BY-SA 4.0","reason":"full multilingual archive not downloaded; isolate Urdu training lexicon with provenance before use","admitted":False}
 (OUT/"corpus-screen.json").write_text(json.dumps(reports,indent=2)+"\n")
if __name__=="__main__":run()
