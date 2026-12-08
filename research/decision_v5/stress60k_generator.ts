/** Frozen stress generator. No classifier imports or predicted labels.
 * Synthetic names/addresses are invented, not citizen records. Distinct
 * composite structures are required, but shared semantic families/templates
 * mean these are correlated synthetic cases, not 60k independent real incidents.
 */
export const departments=["kelectric","kmc","kwsc","sbca","ssgc","sswmb"] as const;
export type Dept=typeof departments[number];
type Lang=0|1|2;
type T=[string,string,string];
type Family={d:Dept,id:string,t:T};
const facts:Family[]=[];
function add(d:Dept,rows:[string,T][]){for(const [id,t] of rows)facts.push({d,id,t});}
add("kelectric",[
["surge",["bijli ka voltage achanak itna barh jata hai ke appliances band ho jate hain","بجلی کا وولٹیج اچانک بہت بڑھ جاتا ہے اور آلات بند ہو جاتے ہیں","The utility voltage repeatedly surges and appliances shut down"]],
["fuse",["public feeder ka fuse baar baar urr jata hai aur supply kat jati hai","سرکاری فیڈر کا فیوز بار بار اڑ جاتا ہے اور سپلائی کٹ جاتی ہے","The public feeder fuse repeatedly blows, cutting the electrical supply"]],
["connector",["bijli ki service taar ka connector pighal gaya hai aur chingari nikalti hai","بجلی کی سروس تار کا کنیکٹر پگھل گیا ہے اور چنگاری نکلتی ہے","The electrical service wire connector has melted and sparks are visible"]],
["leaning-pole",["bijli ka khamba aik taraf jhuk gaya hai aur taar tan gaye hain","بجلی کا کھمبا ایک طرف جھک گیا ہے اور تار کھنچ گئے ہیں","An electricity utility pole is leaning, straining the overhead conductors"]],
["transformer",["distribution transformer se ajeeb awaz aur dhuwan aa raha hai","بجلی کے ٹرانسفارمر سے عجیب آواز اور دھواں آ رہا ہے","The distribution transformer is making an abnormal noise and emitting smoke"]],
["meter",["electricity meter ki reading ghalat barh rahi hai jab supply band thi","بجلی کے میٹر کی ریڈنگ سپلائی بند ہونے کے باوجود بڑھ رہی ہے","The electric meter is incorrectly recording consumption while supply is disconnected"]],
["cable",["bijli ki underground service cable cut ho gayi hai aur poora block andheray mein hai","بجلی کی زیر زمین سروس کیبل کٹ گئی ہے اور پورا بلاک اندھیرے میں ہے","A severed underground electricity service cable has left the block without power"]],
["phase",["teen phase wali bijli ki supply mein aik phase bilkul nahi mil raha","تین فیز والی بجلی کی سپلائی میں ایک فیز نہیں مل رہا","One phase of the three-phase utility supply is missing"]],
["breaker",["electric distribution box ka breaker har kuch minute baad trip kar jata hai","بجلی کے تقسیم والے ڈبے کا بریکر ہر چند منٹ بعد ٹرپ ہو جاتا ہے","The electrical distribution breaker trips every few minutes"]],
["insulation",["utility ke zinda taar ki insulation utar gayi hai","بجلی کے زندہ تار کی موصلیت اتر گئی ہے","Insulation has peeled off an energized utility conductor"]],
]);
add("kmc",[
["crossing",["municipal crossing ka signal dono taraf se kharab hai","بلدیاتی پیدل راستے کا سگنل دونوں طرف سے خراب ہے","The municipal pedestrian crossing signal is malfunctioning"]],
["surface",["public sarak ki asphalt ukhar gayi hai aur gehri khadd ban gayi hai","عوامی سڑک کی اسفالٹ اکھڑ گئی ہے اور گہرا گڑھا بن گیا ہے","The public carriageway surface has disintegrated into a deep pothole"]],
["walkway",["municipal footpath ke tiles uth gaye hain aur chalna mushkil hai","بلدیاتی فٹ پاتھ کی ٹائلیں اکھڑ گئی ہیں اور چلنا مشکل ہے","Public sidewalk paving slabs have lifted and obstruct walking"]],
["bridge",["public paidal pul ki railing ka aik hissa gir gaya hai","عوامی پیدل پل کی ریلنگ کا ایک حصہ گر گیا ہے","A section of the public pedestrian bridge railing has fallen away"]],
["park",["municipal park ka jhoola toot kar neeche latak raha hai","بلدیاتی پارک کا جھولا ٹوٹ کر نیچے لٹک رہا ہے","The municipal park swing has broken and hangs loose"]],
["drain",["barish ke pani ka municipal nala mitti se jam ho gaya hai","بارش کے پانی کا بلدیاتی نالا مٹی سے جام ہو گیا ہے","The municipal stormwater channel is clogged with sediment"]],
["lamp",["public street lamp ka bulb aur fitting dono kharab hain","عوامی اسٹریٹ لائٹ کا بلب اور فٹنگ دونوں خراب ہیں","The public street lamp bulb and fitting are defective"]],
["median",["public road ke divider ki concrete deewar toot gayi hai","عوامی سڑک کے ڈیوائیڈر کی کنکریٹ دیوار ٹوٹ گئی ہے","The concrete barrier of the public road median has broken"]],
["underpass",["municipal underpass ki surface dhans gayi hai","بلدیاتی انڈر پاس کی سطح دھنس گئی ہے","The municipal underpass surface has subsided"]],
["bollard",["public footpath par protective bollards ukhar gaye hain","عوامی فٹ پاتھ کے حفاظتی ستون اکھڑ گئے ہیں","The protective bollards on the public sidewalk have been uprooted"]],
]);
add("kwsc",[
["tap",["peene ke pani ke nal se bhoora pani aa raha hai","پینے کے پانی کے نل سے بھورا پانی آ رہا ہے","Brown contaminated water is coming from drinking-water taps"]],
["sewer",["public sewer line se gandagi wapas gharon ki taraf aa rahi hai","سرکاری سیوریج لائن سے گندا پانی گھروں کی طرف واپس آ رہا ہے","The public sanitary sewer is backing up toward homes"]],
["main",["municipal pani ki main pipeline mein suraakh hai aur pani zaya ho raha hai","بلدیاتی پانی کی مین پائپ لائن میں سوراخ ہے اور پانی ضائع ہو رہا ہے","A hole in the municipal water main is wasting drinking water"]],
["hydrant",["public water hydrant ka valve band nahi hota aur pani beh raha hai","سرکاری پانی کے ہائیڈرنٹ کا والو بند نہیں ہوتا اور پانی بہہ رہا ہے","The public water hydrant valve cannot be shut and water keeps flowing"]],
["manhole",["sewer manhole ka cover toot gaya hai aur khula reh gaya hai","سیوریج مین ہول کا ڈھکن ٹوٹ گیا ہے اور کھلا رہ گیا ہے","A sanitary sewer manhole cover has broken, leaving the opening exposed"]],
["reservoir",["municipal water reservoir ki outlet pipe leak ho rahi hai","بلدیاتی پانی کے ذخیرے کی آؤٹ لیٹ پائپ سے پانی رس رہا ہے","The municipal water reservoir outlet pipe is leaking"]],
["pump",["KWSC ke sewer pumping station ka pump band ho gaya hai","سیوریج پمپنگ اسٹیشن کا بلدیاتی پمپ بند ہو گیا ہے","The public sewer pumping station pump has failed"]],
["pressure",["public water supply ka pressure itna kam hai ke nal tak nahi pohanchta","بلدیاتی پانی کی سپلائی کا پریشر اتنا کم ہے کہ نل تک نہیں پہنچتا","The municipal water supply pressure is too low to reach the taps"]],
["valve",["pani ki distribution line ka isolation valve jam hai","پانی کی تقسیم والی لائن کا والو جام ہے","The public water distribution isolation valve is stuck"]],
["odor",["peene ke pani ki supply mein sewer jaisi badboo aa rahi hai","پینے کے پانی کی سپلائی میں سیوریج جیسی بدبو آ رہی ہے","The drinking-water supply smells strongly of sewage"]],
]);
add("ssgc",[
["pressure",["sui gas ka pressure roz itna kam hota hai ke chulha bujh jata hai","سوئی گیس کا پریشر روز اتنا کم ہوتا ہے کہ چولہا بجھ جاتا ہے","Natural gas pressure repeatedly drops until the stove flame goes out"]],
["joint",["gas company ki service pipe ka joint se gas ris rahi hai","گیس کمپنی کی سروس پائپ کے جوڑ سے گیس رس رہی ہے","Natural gas is escaping from the utility service pipe joint"]],
["regulator",["gas regulator se seeti ki awaz aur gas ki boo aa rahi hai","گیس ریگولیٹر سے سیٹی کی آواز اور گیس کی بو آ رہی ہے","The gas regulator is hissing and emitting a gas odor"]],
["meter",["gas meter ki seal kharab hai aur inlet se gas nikalti hai","گیس میٹر کی سیل خراب ہے اور گیس نکل رہی ہے","The gas meter inlet seal is defective and leaking"]],
["main",["public gas main ka valve jam gaya hai aur supply nahi aa rahi","گیس کی سرکاری مین لائن کا والو جام ہے اور سپلائی نہیں آ رہی","The public gas main valve is stuck and supply is unavailable"]],
["riser",["gas service riser pipe zang lagne se phat gayi hai","گیس کی سروس پائپ زنگ لگنے سے پھٹ گئی ہے","A corroded gas service riser has ruptured"]],
["outage",["gas supply poori gali mein teen din se gayab hai","پوری گلی میں گیس کی سپلائی تین دن سے غائب ہے","Piped natural gas service has been absent throughout the street for three days"]],
["flange",["gas utility pipeline ke flange se lagataar gas leak ho rahi hai","گیس کی سپلائی پائپ کے جوڑ سے مسلسل گیس رس رہی ہے","A flange on the gas utility distribution pipe is continuously leaking"]],
["vent",["gas pressure regulator ka vent khula reh gaya hai aur gas chhor raha hai","گیس کے پریشر ریگولیٹر کا وینٹ کھلا ہے اور گیس نکل رہی ہے","The gas pressure regulator vent is continuously releasing gas"]],
["billing",["gas meter ki reading ghalat record ho rahi hai aur bill barh raha hai","گیس میٹر کی ریڈنگ غلط درج ہو رہی ہے اور بل بڑھ رہا ہے","The gas meter is incorrectly recording consumption and increasing the bill"]],
]);
add("sswmb",[
["collection",["kachra collection walay kai din se nahi aaye aur gharon ka kachra pada hai","کچرا اٹھانے والے کئی دن سے نہیں آئے اور گھریلو کچرا پڑا ہے","The refuse collection crew has missed the area for days, leaving household waste"]],
["bin",["municipal kachra container bhar kar bahar gir raha hai","بلدیاتی کوڑا دان بھر کر کچرا باہر گرا رہا ہے","The municipal refuse container is overfilled and spilling waste"]],
["market",["sabzi mandi mein sadi hui sabzi ka kachra jama hai","سبزی منڈی میں سڑی ہوئی سبزی کا کچرا جمع ہے","Rotting vegetable waste has accumulated in the produce market"]],
["sweep",["public safai walon ne bazaar ki safai karna chhor diya hai","بلدیاتی صفائی کے عملے نے بازار کی صفائی چھوڑ دی ہے","The municipal sweeping service has stopped cleaning the market"]],
["dump",["khaali public jagah par solid waste ka dher phenk diya gaya hai","عوامی خالی جگہ پر ٹھوس کچرے کا ڈھیر پھینکا گیا ہے","A pile of solid municipal refuse has been dumped on public land"]],
["animal",["mara hua janwar public walkway ke paas para hai aur nahi uthaya gaya","مردہ جانور عوامی پیدل راستے کے پاس پڑا ہے اور نہیں اٹھایا گیا","A dead animal beside the public walkway has not been removed"]],
["transfer",["waste transfer station ke containers khaali nahi kiye ja rahe","کچرا منتقل کرنے کے مرکز کے ڈبے خالی نہیں کیے جا رہے","Refuse containers at the waste transfer station are not being emptied"]],
["truck",["kachra uthane wali gaari is block mein nahi pohanchi","کچرا اٹھانے والی گاڑی اس بلاک میں نہیں پہنچی","The municipal waste collection vehicle has not reached this block"]],
["burning",["jama kachray ke dher se dhuwan uth raha hai aur safai nahi hui","جمع کچرے کے ڈھیر سے دھواں اٹھ رہا ہے اور صفائی نہیں ہوئی","Smoke is rising from an accumulated pile of municipal refuse that has not been cleared"]],
["bulky",["public collection point par phenkay huay puranay furniture ka dher nahi uthaya gaya","عوامی کچرا جمع کرنے کی جگہ پر پرانا فرنیچر نہیں اٹھایا گیا","Discarded bulky furniture at the public waste collection point remains uncollected"]],
]);
add("sbca",[
["beam",["imarat ki structural beam ka concrete gir raha hai aur sariya nazar aa raha hai","عمارت کی شہتیر کا کنکریٹ گر رہا ہے اور سریا نظر آ رہا ہے","Concrete is spalling from the building's structural beam, exposing reinforcement"]],
["floor",["builder manzoor shuda naqshay ke baghair extra manzil bana raha hai","بلڈر منظور شدہ نقشے کے بغیر اضافی منزل بنا رہا ہے","The builder is adding an additional floor without approved plans"]],
["column",["builder load bearing column ko kaat raha hai","بلڈر بوجھ اٹھانے والا ستون کاٹ رہا ہے","The builder is cutting a load-bearing column"]],
["balcony",["imarat ki balcony ka slab jhuk gaya hai aur girne ka khatra hai","عمارت کی بالکونی کا سلیب جھک گیا ہے اور گرنے کا خطرہ ہے","The building's balcony slab has deflected and is at risk of collapse"]],
["foundation",["building ki foundation mein daraar barhti ja rahi hai","عمارت کی بنیاد میں دراڑ بڑھتی جا رہی ہے","A crack in the building foundation is progressively widening"]],
["basement",["builder basement ko baghair permission aur gehra khod raha hai","بلڈر بغیر اجازت تہہ خانہ مزید گہرا کھود رہا ہے","The builder is deepening the basement excavation without permission"]],
["exit",["building ka approved emergency exit ghair qanooni deewar se band kar diya hai","عمارت کا منظور شدہ ہنگامی راستہ غیر قانونی دیوار سے بند کر دیا گیا ہے","Unauthorized construction has blocked the building's approved emergency exit"]],
["sealed",["sealed imarat mein builder ne dobara construction shuru kar di hai","سیل شدہ عمارت میں بلڈر نے دوبارہ تعمیر شروع کر دی ہے","Construction has resumed inside a sealed building"]],
["conversion",["residential imarat ko bina approval commercial banane ki tameer chal rahi hai","رہائشی عمارت کو بغیر منظوری تجارتی بنانے کی تعمیر جاری ہے","Unauthorized construction is converting a residential building to commercial use"]],
["wall",["building ki structural deewar mein gehri daraar hai aur plaster girta hai","عمارت کی ساختی دیوار میں گہری دراڑ ہے اور پلستر گرتا ہے","A deep crack in the building's structural wall is causing plaster to fall"]],
]);
const effects:Record<Dept,T>={
kelectric:["is ke natijay mein pani ki electric motor nahi chalti","جس کے نتیجے میں پانی کی موٹر نہیں چلتی","As a direct consequence, the water pump cannot operate"],
kmc:["is band raaste ki wajah se waste collection ki gaari andar nahi aa pati","اسی بند راستے کے باعث کچرا اٹھانے والی گاڑی نہیں آ سکتی","As a direct consequence, the waste collection vehicle cannot enter"],
kwsc:["isi wajah se sarak par pani jama hai magar sarak khud theek hai","اسی وجہ سے سڑک پر پانی جمع ہے مگر سڑک خود ٹھیک ہے","As a direct consequence, water covers the road but the road surface itself is intact"],
ssgc:["is ke natijay mein ghar ka gas chulha nahi jalta","جس کے نتیجے میں گھر کا چولہا نہیں جلتا","As a direct consequence, the gas burner cannot operate"],
sswmb:["is kachray ki wajah se footpath se chalna mushkil hai","اسی کچرے کے باعث فٹ پاتھ سے گزرنا مشکل ہے","As a direct consequence, pedestrians cannot use the footpath easily"],
sbca:["isi construction ki wajah se paidal rasta ruk raha hai","اسی تعمیر کے باعث پیدل راستہ بند ہو رہا ہے","As a direct consequence, the pedestrian walkway is obstructed"],
};
const context:Record<Dept,T>={
kelectric:["bijli ke khambay ke paas","بجلی کے کھمبے کے پاس","near the electricity pole"],
kmc:["public road ke kinare","عوامی سڑک کے کنارے","beside the public road"],
kwsc:["pani ki tanki ke paas","پانی کی ٹنکی کے پاس","near the public water tank"],
ssgc:["gas meter ke paas","گیس میٹر کے پاس","near the gas meter"],
sswmb:["kachra container ke paas","کوڑا دان کے پاس","near the refuse container"],
sbca:["imarat ke samne","عمارت کے سامنے","outside the building"],
};
const framing:T[]=[
["Janab main bohat pareshan hoon aur aap se guzarish hai ke meri baat poori parhein","جناب میں بہت پریشان ہوں اور آپ سے گزارش ہے کہ میری بات پوری پڑھیں","I am writing because I am very frustrated and would appreciate someone reading my entire report"],
["Bhai pehle bhi office walon ko bataya tha magar ab tak koi jawab nahi mila","بھائی پہلے بھی دفتر والوں کو بتایا تھا مگر اب تک کوئی جواب نہیں ملا","I contacted the office previously and have not received a useful response"],
["Assalam o alaikum, meri darkhwast hai ke is report par tawajjo di jaye","السلام علیکم میری درخواست ہے کہ اس رپورٹ پر توجہ دی جائے","Hello, please give this report your attention and arrange for the relevant team"],
["Hum log is maslay se tang aa chukay hain aur ab samajh nahi aa rahi ke kis se raabta karein","ہم لوگ اس مسئلے سے تنگ آ چکے ہیں اور اب سمجھ نہیں آ رہی کس سے رابطہ کریں","Everyone here is frustrated and we have been passed from one office to another"],
["Mein kaafi arsay se yahan rehta hoon aur pehle bhi darkhwast de chuka hoon","میں کافی عرصے سے یہاں رہتا ہوں اور پہلے بھی درخواست دے چکا ہوں","I have lived here for a long time and have submitted a report before"],
["Meri baat ko mamooli samajh kar band na kar dein, ghar walay bhi pareshan hain","میری بات کو معمولی سمجھ کر بند نہ کر دیں گھر والے بھی پریشان ہیں","Please do not dismiss this report as trivial; my family is also concerned"],
["Roz ka kaam mushkil ho raha hai aur kisi ne aa kar dekha bhi nahi","روز کا کام مشکل ہو رہا ہے اور کسی نے آ کر دیکھا بھی نہیں","Daily routines are becoming difficult and no one has come to inspect the situation"],
["Main sirf chahta hoon ke zimmedar log khud aa kar halaat dekh lein","میں صرف چاہتا ہوں کہ ذمہ دار لوگ خود آ کر حالات دیکھ لیں","I simply want the responsible team to come and see the situation themselves"],
["Phone par aik daftar doosray daftar ka naam leta hai, hum kahan jayen","فون پر ایک دفتر دوسرے دفتر کا نام لیتا ہے ہم کہاں جائیں","On the phone each office tells me to contact another office, and I am tired of it"],
["Hum ne padosiyon se bhi baat ki hai, sab log is surat e haal se pareshan hain","ہم نے پڑوسیوں سے بھی بات کی ہے سب لوگ اس صورت حال سے پریشان ہیں","I have spoken to neighbors and everyone is concerned about the situation"],
["Mujhe report darj karwane ka tareeqa bataya gaya tha is liye tafseel likh raha hoon","مجھے رپورٹ درج کروانے کا طریقہ بتایا گیا تھا اس لیے تفصیل لکھ رہا ہوں","I was told to submit a written report, so I am providing the details here"],
["Kaafi din guzar gaye hain aur humein ab bhi kisi ke jawab ka intezar hai","کافی دن گزر گئے ہیں اور ہمیں اب بھی کسی کے جواب کا انتظار ہے","Several days have passed and we are still waiting for someone to respond"],
];
const govt:T[]=[
["Hukumat ko sirf vote chahiye, awam ki fikar kisi ko nahi","حکومت کو صرف ووٹ چاہیے عوام کی فکر کسی کو نہیں","The government seems to care about votes rather than ordinary residents"],
["Tax hum dete hain lekin in nikammay hukmaranon ko koi parwah nahi","ٹیکس ہم دیتے ہیں مگر ان نکمے حکمرانوں کو کوئی پرواہ نہیں","We pay taxes but these incompetent officials do not seem to care"],
["Allah janay ye hukumat kis kaam ki hai, bas waaday aur tasveerain","اللہ جانے یہ حکومت کس کام کی ہے بس وعدے اور تصویریں","What is the point of a government that offers promises and photographs instead of action"],
["Sarkari log sirf kursi par baithay hain, awam ka haal dekhne wala koi nahi","سرکاری لوگ صرف کرسی پر بیٹھے ہیں عوام کا حال دیکھنے والا کوئی نہیں","Officials sit in their offices while ordinary people struggle"],
["Wazir sahib speeches dete rehte hain aur hamari baat sunne wala koi nahi","وزیر صاحب تقریریں دیتے رہتے ہیں اور ہماری بات سننے والا کوئی نہیں","Ministers keep making speeches and nobody listens to our concerns"],
["Ye sara nizam hi bakwas hai, in ko awam ka ehsaas nahi","یہ سارا نظام ہی بکواس ہے ان کو عوام کا احساس نہیں","This whole system is ridiculous and officials have no concern for citizens"],
];
const abuse:T[]=[
["Bhenchod ye kya bakwas hai, har baar humein hi zaleel hona parta hai","بہنچود یہ کیا بکواس ہے ہر بار ہمیں ہی ذلیل ہونا پڑتا ہے","What the fuck is this bullshit, ordinary people are humiliated every time"],
["Saala harami nizam, in nikammay logon se koi kaam nahi hota","سالا حرامی نظام ان نکمے لوگوں سے کوئی کام نہیں ہوتا","This damn useless system, these assholes never get anything done"],
["Madarchod hukmaran bas apni kursi bachate hain, hum zaleel ho rahe hain","مادرچود حکمران بس اپنی کرسی بچاتے ہیں ہم ذلیل ہو رہے ہیں","These fucking officials only look after themselves while we suffer"],
["Lanat hai is ghatiya intizam par, ullu ke patthay koi kaam nahi karte","لعنت ہے اس گھٹیا انتظام پر الو کے پٹھے کوئی کام نہیں کرتے","To hell with this lousy administration, these idiots never do their jobs"],
["Kya chutiyapa chal raha hai, banda kitni dafa darkhwast de","کیا چوتیاپا چل رہا ہے بندہ کتنی دفعہ درخواست دے","What a fucking mess, how many times must someone submit a report"],
["Kameenay afsar bas waqt zaya karte hain, bakwas band karo","کمینے افسر بس وقت ضائع کرتے ہیں بکواس بند کرو","These lousy officials waste our time, enough of this bullshit"],
];
const closing:T[]=[
["Meherbani kar ke is par foran tawajjo dein aur mujhe report ka jawab bhejein","مہربانی کر کے اس پر فوری توجہ دیں اور مجھے رپورٹ کا جواب بھیجیں","Please take this seriously and send me an update about the report"],
["Main chahta hoon ke koi zimmedar banda aaye aur khud surat e haal dekh le","میں چاہتا ہوں کہ کوئی ذمہ دار بندہ آئے اور خود صورتحال دیکھ لے","I want a responsible employee to visit and assess the situation personally"],
["Sirf tasalli dene ke bajaye haqeeqi karwai ki zaroorat hai","صرف تسلی دینے کے بجائے حقیقی کارروائی کی ضرورت ہے","Rather than giving assurances, please take meaningful action"],
["Mere ghar walay bhi pareshan hain, kisi ko jaldi bhej dein","میرے گھر والے بھی پریشان ہیں کسی کو جلدی بھیج دیں","My family is worried too, so please arrange for someone to come soon"],
["Is dafa report ko baghair dekhe close na karna, shukriya","اس دفعہ رپورٹ کو بغیر دیکھے بند نہ کرنا شکریہ","Please do not close this report without investigating it this time"],
["Mujhe koi lambi taqreer nahi chahiye, sirf kaam hona chahiye","مجھے کوئی لمبی تقریر نہیں چاہیے صرف کام ہونا چاہیے","I do not need another long speech; I just want the matter dealt with"],
];
const first=["Adeel","Zoya","Bilal","Hina","Farhan","Sana","Noman","Mariam","Usman","Ayesha","Raza","Iqra"];
const last=["Nadeem","Kamal","Saeed","Rashid","Javed","Rafiq","Aziz","Shahid","Nisar","Hameed"];
const streets=["Gul-Sitara","Noor-Sahil","Mehran-Nau","Sadaf-Bagh","Aabishan","Naya-Rang","Zar-e-Nau","Safa-Gul","Darya-Nishan","Aftab-Bagh"];
const lead:T[]=[["Asal shikayat yeh hai ke","اصل شکایت یہ ہے کہ","My actual complaint is that"],["Jo baat report karni hai woh yeh hai","جو بات رپورٹ کرنی ہے وہ یہ ہے","Here is the problem I need to report"],["Halaat yeh hain","حالات یہ ہیں","This is what is happening"],["Mere ilaqay mein","میرے علاقے میں","In my neighborhood"],["Please note karein","براہ کرم نوٹ کریں","Please note"],["","", ""]];
const join:T[]=[["Is se alag","اس سے الگ","Separately"],["Is ke ilawa","اس کے علاوہ","In addition"],["Doosri shikayat yeh hai ke","دوسری شکایت یہ ہے کہ","The other issue is that"],["Aur alag se","اور الگ سے","Quite independently"],["Aur doosri taraf","اور دوسری طرف","Also, in another part of the area"],["Is ka pehle maslay se koi talluq nahi","اس کا پہلے مسئلے سے کوئی تعلق نہیں","This is unrelated to the first problem"],["Saath hi","ساتھ ہی","Also"],["","", ""]];
const deny:T[]=[["Ye baat ghalat hai ke {x}, is ki koi shikayat nahi","یہ بات غلط ہے کہ {x} اس کی کوئی شکایت نہیں","It is not true that {x}; there is no such fault"],["Main yeh nahi keh raha ke {x}","میں یہ نہیں کہہ رہا کہ {x}","I am not reporting that {x}"],["Log keh rahe thay ke {x}, magar yeh afwah ghalat hai","لوگ کہہ رہے تھے کہ {x} مگر یہ خبر غلط ہے","People claimed that {x}, but that claim is false"]];
const resolved:T[]=[["Pehle yeh masla tha ke {x}, ab repair mukammal hai","پہلے یہ مسئلہ تھا کہ {x} مگر اب مرمت مکمل ہو گئی ہے","Previously {x}, but the repair has been completed"],["Purani shikayat thi ke {x}, ab sab theek hai","پرانی شکایت تھی کہ {x} اب سب ٹھیک ہے","The old report stated that {x}; it is now normal"],["Kal tak {x}, aaj masla hal ho gaya hai","کل تک {x} آج مسئلہ حل ہو گیا ہے","Until yesterday {x}; the issue has now been resolved"]];
const uncertain:T[]=[["Mujhe yaqeen nahi ke {x} ya sirf afwah hai","مجھے یقین نہیں کہ {x} یا صرف افواہ ہے","I cannot confirm whether {x} or whether this is a rumor"],["Shayad {x}, confirm nahi kar saka","شاید {x} تصدیق نہیں کر سکا","Maybe {x}, but I cannot verify it"],["Logon se suna hai ke {x}, khud nahi dekha","لوگوں سے سنا ہے کہ {x} خود نہیں دیکھا","I have only heard that {x}; I have not seen it myself"]];
function rng(seed:number){let x=seed>>>0||1;return (n:number)=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)%n;};}
const fill=(t:string,x:string)=>t.replace("{x}",x);
const normalize=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}\s]+/gu," ").trim();
export type Row={id:string;primary:Dept;expected:Dept[]|"defer";bucket:string;language:string;text:string;families:string[];signature:string;flags:{long:boolean;identity:boolean;abuse:boolean;government:boolean};words:number};
export function* generate(perDept=10000):Generator<Row>{
 const seen=new Set<string>(),structures=new Set<string>();
 const r=rng(0x75bd1923);
 for(const primary of departments){
  const own=facts.filter(f=>f.d===primary),other=facts.filter(f=>f.d!==primary);
  for(let i=0;i<perDept;i++){
   const k=i%100,bucket=k<25?"single":k<60?"dual":k<70?"causal":k<78?"causal_independent":k<84?"negated":k<90?"resolved":k<94?"context":k<97?"review_three":"review_uncertain";
   let result:Row|undefined;
   for(let attempt=0;attempt<200&&!result;attempt++){
    const lang=(i%4===3?r(3):i%4) as Lang,mixed=i%4===3;
    const li=(n:number)=>(mixed&&n%2===1?(lang+1+r(2))%3:lang) as Lang;
    const a=own[r(own.length)],b=other[r(other.length)],cs=other.filter(f=>f.d!==b.d),c=cs[r(cs.length)];
    const la=li(0),lb=li(1),lc=li(2),l1=r(lead.length),j1=r(join.length),j2=r(join.length),role=r(3),order=r(2),causalForm=r(2);
    let core:string[]=[(lead[l1][la]+" "+a.t[la]).trim()],expected:Dept[]|"defer"=[primary],fs=[a.id];
    const independent=(f:Family,l:Lang,j:number)=>(join[j][l]+" "+f.t[l]).trim();
    if(bucket==="dual"){core.push(independent(b,lb,j1));expected=[primary,b.d].sort() as Dept[];fs.push(b.id);if(order)core.reverse();}
    if(bucket==="causal"||bucket==="causal_independent"){
     if(causalForm)core.push(effects[primary][la]);else core[0]+=", "+effects[primary][la];
     if(bucket==="causal_independent"){core.push(independent(b,lb,j1));expected=[primary,b.d].sort() as Dept[];fs.push(b.id);}
    }
    if(bucket==="negated"||bucket==="resolved"){const x=fill((bucket==="negated"?deny:resolved)[role][lb],b.t[lb]);if(order)core.unshift(x);else core.push(x);fs.push(b.id);}
    if(bucket==="context"){core[0]=context[b.d][la]+", "+a.t[la];fs.push("context-"+b.d);}
    if(bucket==="review_three"){core.push(independent(b,lb,j1),independent(c,lc,j2));expected="defer";fs.push(b.id,c.id);}
    if(bucket==="review_uncertain"){core=[fill(uncertain[role][la],a.t[la])];if(order){core.push(independent(b,lb,j1));fs.push(b.id);}expected="defer";}
    const long=i%10!==0,identity=i%5!==0,abusive=i%4!==0,government=i%5!==1;
    const fr=[r(framing.length),r(framing.length),r(framing.length),r(framing.length)].filter((x,j,arr)=>arr.indexOf(x)===j);
    const gi=r(govt.length),ai=r(abuse.length),cl=r(closing.length),position=r(4);
    const signature=JSON.stringify([primary,bucket,lang,mixed,fs,la,lb,lc,l1,j1,j2,role,order,causalForm,long,identity,abusive,government,fr,gi,ai,cl,position]);
    if(structures.has(signature))continue;
    const pre=long?fr.slice(0,2).map(x=>framing[x][lang]):[],post=long?fr.slice(2).map(x=>framing[x][lang]):[];
    if(identity){const name=first[r(first.length)]+" "+last[r(last.length)],addr="House "+(r(899)+101)+", Lane "+(r(89)+11)+", "+streets[r(streets.length)]+" (fictional test locality)";const id=lang===0?"Mera naam "+name+" hai aur mera ghar "+addr+" hai":lang===1?"میرا نام "+name+" ہے اور میرا پتہ "+addr+" ہے":"My name is "+name+" and my home address is "+addr;pre.push(id);}
    if(government)(position%2?pre:post).push(govt[gi][lang]);
    if(abusive)(position<2?pre:post).push(abuse[ai][lang]);
    if(long)post.push(closing[cl][lang]);
    const punctuation=lang===1?"۔ ":". ";
    const text=[...pre,...core,...post].join(punctuation)+punctuation.trim();
    const key=normalize(text),words=text.trim().split(/\s+/u).length;
    if(words>200||seen.has(key))continue;
    seen.add(key);structures.add(signature);
    result={id:primary+"-"+i,primary,expected,bucket,language:mixed?"mixed":(["roman_urdu","urdu","english"][lang]),text,families:fs,signature,flags:{long,identity,abuse:abusive,government},words};
   }
   if(!result)throw Error("could not generate unique structure "+primary+" "+i);
   yield result;
  }
 }
}
