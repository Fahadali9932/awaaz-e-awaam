# Newly authored blind diagnostic. Do not import into any fitting script.
# Each tuple: gold department, category, complaint. No generated template permutations.
SINGLES={
"kelectric":[
("short","bjl bnd hy"),
("short","lait phir chali gai"),
("short","feeder bar bar trip horha"),
("plain","ghar ka meter chal raha tha achanak poori street ki supply chali gayi"),
("plain","har ghar mein aik hi waqt par bulb bujh gaya abhi tak roshni nahi aayi"),
("plain","khambay se service cable latak kar zameen tak aa gayi hai"),
("plain","hamaray transformer ka fuse bar bar urr jata hai"),
("plain","supply ka voltage itna neecha hai ke stabilizer bhi cut maar deta hai"),
("implicit","puri building aur sath wali dukano ke meter ki display ek sath off ho gayi hai"),
("implicit","poore ilaqe mein UPS bhi jawab de gaye hain mains supply wapas hi nahi aayi"),
("context","pani ka intezam ho gaya hai magar gharon ke meter abhi tak supply nahi dikha rahe"),
("context","water board office ke samnay wala bijli ka pole current maar raha hai"),
("context","kachray ki gaari aa kar chali gayi thi uske baad se yahan bijlee nahi aayi"),
("long","bhai do din pehle bhi yehi takleef thi aaj phir subah namaz ke baad poori line ke gharon mein supply khatam ho gayi bachay school se aa chuke hain kuch karo"),
("long","main ne meter ki reading check kar li bill bhi jama hai lekin hamari taraf ki utility line mein aik phase bilkul nahi aa raha doosri gali mein sab chal raha hai")
],
"kmc":[
("short","srk ki halat kharab hy"),
("short","footpath dhans gya"),
("short","street ki batti bujhi pari"),
("plain","sarak par itna bara khadda hai ke bike ka tyre us mein atak jata hai"),
("plain","public pul ke kinare ki lohay ki baarr nikal gayi hai"),
("plain","gali ka cement wala farsh jagah jagah se ukhar raha hai"),
("plain","barsati naalay mein rait jamne se baarish ki nikasi nahi ho rahi"),
("plain","underpass ke andar municipal lamp raat ko jalte hi nahi"),
("implicit","chalne walon ke liye banay huay public raste ki tiles toot kar bahar nikli hui hain"),
("implicit","gaari ko bachate bachate ulatnay ka khatra hai main road par gehri dhansi hui jagah hai"),
("context","gas ka kaam khatam ho chuka magar main road ki khudi hui satah ab tak nahi banayi"),
("context","bijli gharon mein theek aa rahi hai bas public streetlights kaam nahi kartin"),
("context","water board ke daftar ke bahar ka footpath toot kar baith gaya hai"),
("long","ada roz yahan se school ki van guzarti hai poori pakki sarak par purane khadday itne gehre ho gaye ke driver ko ulta rasta lena parta hai road ki marammat karao"),
("long","aaj thori si barish hui aur yahan barsati nikasi bilkul band nikli sarak par ghutno tak barsaat ka pani khara hai sewer overflow ka masla nahi hai nala saaf karwayen")
],
"kwsc":[
("short","nalka sookha pra hy"),
("short","gatr ubal rha"),
("short","water supply ka preshr zero"),
("plain","hamaray ghar ke nal se rust jaisa surkh pani nikalta hai"),
("plain","pani ki main line mein surakh se sadak par supply zaya ho rahi hai"),
("plain","peenay ke pani mein ajeeb si sewer wali boo aati hai"),
("plain","sewer ka manhole khula para hai dhakkan nahi lagaya gaya"),
("plain","municipal line se itni kam dhar aati hai ke balti bharne mein ghanta lagta"),
("implicit","mohallay mein sab nal khol kar baithay hain kisi ke bartan mein aik qatra bhi nahi gira"),
("implicit","toilet ke bahar public sewer chamber se gandagi ulat kar gali mein aa rahi hai"),
("context","motor chalti hai bijli bhi maujood hai magar supply wali pipe andar se khali hai"),
("context","gas company ke office ke peeche public sewer chamber jam para hai"),
("context","kachra uth gaya hai lekin naali se nahi sewer manhole se ganda pani nikal raha"),
("long","ham roz baltiyan bharne ke liye nal ke paas intezar karte hain pichlay jumay ke baad aik dafa bhi municipal supply nahi mili poora ghar bazar se pani la raha hai"),
("long","pehle supply saaf aati thi ab do hafton se jab bhi nal kholte hain kaalay zarraat aur badboo aati hai bachon ko ye pani pilana mumkin nahi")
],
"ssgc":[
("short","gss bnd pari hy"),
("short","sui ka preshar kam"),
("short","gas meter ka joint ris rha"),
("plain","sui gas ki supply nashtay ke waqt bilkul ruk jati hai"),
("plain","gali se guzarti gas main ke paas musalsal gas ki boo aa rahi"),
("plain","gas regulator mein leak hai meter ke bahar se seeti ki awaz aati hai"),
("plain","mohallay ki gas pipeline dab gayi hai kisi ghar mein supply nahi pahunchti"),
("plain","chulhay ki flame gas pressure girne se baar baar bujh jati hai"),
("implicit","saray parosi piped chulhay jalane ki koshish kar rahe hain ek ke ghar mein bhi aag nahi pakarti"),
("implicit","raat ko khana banana mushkil hai sui ki supply itni halki milti hai ke degchi garam nahi hoti"),
("context","pani ki line theek chalti hai lekin gas meter ke inlet se gas nikal rahi hai"),
("context","electricity puri hai magar natural gas supply subah se gayab hai"),
("context","kachra collection point ke qareeb gas distribution pipe se leak sunayi de raha hai"),
("long","bhai cylinder ki baat nahi kar raha jo sarkari sui gas connection laga hua hai uski supply poore block mein do roz se nahi aayi hum ne parosiyon se bhi tasdeeq kar li"),
("long","kal raat se jab meter ka valve khola jata hai gas ki bohat tez boo bahar joint ke paas aati hai log darr kar meter band kar ke baithay hain utility ka banda bhejein")
],
"sswmb":[
("short","koora pra hy uthao"),
("short","safai gari ni ai"),
("short","public bin bhar chuka"),
("plain","kachra lene wala truck teen roz se hamaray stop par nahi ruka"),
("plain","gali ke konay par phenkay huay waste ka dher roz barh raha hai"),
("plain","public garbage container ka sara maal bahar bikhar gaya hai"),
("plain","mohallay ki safai par mamoor sweeper hazri nahi de raha raste ganday paray hain"),
("plain","bazaar ke public raste mein mara hua janwar para hai koi hatane nahi aaya"),
("implicit","har roz dukandaar band thailay collection point par rakhte hain ab wahan thailon ka pahaad ban gaya koi gaari nahi aati"),
("implicit","machar aur makhiyan khanay ke phenkay huay avshesh ke dher se nikal rahe hain koi municipal collection nahi ho rahi"),
("context","nalon ka pani theek nikal raha hai masla public dustbin se bahar nikla koora hai"),
("context","bijli office ke gate ke bahar garbage jama hai collection team nahi aati"),
("context","sarak ki marammat ho chuki lekin waste ki boriyan abhi tak uthayi nahi gayin"),
("long","sain ham ne dukano ka koora ikatha kar ke public pickup ki jagah par rakh diya tha ab hafta guzra us jagah par gaari hi nahi aayi smell ki wajah se customer bhi nahi rukte"),
("long","bachon ke school ke samnay public kachra container itna bhar gaya ke log ab bag us ke gird rakhte hain hawa se saara waste raste mein phailta hai roz collection karwayen")
],
"sbca":[
("short","ghair qanooni floor ban rha"),
("short","plaza ka pillar phat rha"),
("short","bina approval tameer jari"),
("plain","imarat ki load bearing deewar ko dukaan banane ke liye nikal diya gaya"),
("plain","approved building plan mein chaar manzilen hain contractor chhatti manzil bana raha hai"),
("plain","basement ki khudai se barabar ki building ki bunyad khisak rahi hai"),
("plain","plaza ke structural column ka concrete jhar gaya steel bahar nazar aa raha"),
("plain","building ki chhat ka asal slab neeche ki taraf jhuk gaya hai"),
("implicit","upar ke floor ka sara bojh jis sutoon par tha usko aadha kaat diya gaya hai imarat hilti mehsoos hoti hai"),
("implicit","naqshay mein khuli jagah dikhayi gayi thi ab builder usi jagah kamray bana kar bech raha hai"),
("context","road bilkul theek hai masla us ke kinare ki building ka jhukta hua structural pillar hai"),
("context","pani aur gas dono theek hain lekin malik bina building approval mazeed floor utha raha hai"),
("context","electric office ke barabar wali imarat mein support deewar gira kar structure badal diya hai"),
("long","hum neeche rehte hain upar malik ne pehle se manzoor shuda naqsha badal kar mazeed kamray aur aik poora floor bana diya koi ijazat nahi dikhata building authority inspection kare"),
("long","barabar wale plot mein gehri basement khodi ja rahi hai kisi qism ki structural shoring nahi lagayi hamari imarat ki bunyad aur pillars mein nayi daraaren aa gayi hain")
]}
CONTROLS=[
("review",[],"kal bijli chali gayi thi ab har ghar mein wapas aa chuki koi masla nahi"),
("review",[],"gas aur pani dono ki supply theek chal rahi hai"),
("review",[],"mera mobile network call nahi mila raha"),
("review",[],"hamara masla bohat bara hai koi aa kar check kar lein"),
("review",[],"pipe kharab hai magar kis cheez ki pipe maloom nahi"),
("review",[],"bijli band hai gas bhi nahi aa rahi aur pani ki main supply bhi band hai"),
("review",[],"sarak toot gayi hai public bin bhar gaya aur plaza ka pillar girne wala hai"),
("dual",["kelectric","ssgc"],"mohallay ki electrical supply gayab hai aur alag se sui gas ka pressure bhi zero hai"),
("dual",["kwsc","sswmb"],"nal mein pani nahi mil raha doosri shikayat public koora truck nahi aa raha"),
("dual",["kmc","sbca"],"main road ka footpath dhans gaya hai aur barabar ki imarat ka structural pillar jhuk gaya hai"),
("dual",["kelectric","kwsc"],"feeder trip kar raha hai iske ilawa water board ki main line phat kar pani zaya kar rahi hai"),
("dual",["ssgc","sswmb"],"gas distribution line se gas ris rahi hai aur public kachra container ka waste nahi uthaya ja raha")
]
def rows():
    ret=[]
    for d,ss in SINGLES.items():
        for j,(cat,t) in enumerate(ss):
            ret.append({"id":f"new-{d}-{j+1:02}","text":t,"expected":[d],"review":False,"bucket":"single","style":cat})
    for j,(cat,ds,t) in enumerate(CONTROLS):
        ret.append({"id":f"new-control-{j+1:02}","text":t,"expected":sorted(ds),"review":cat=="review","bucket":cat,"style":"control"})
    return ret
