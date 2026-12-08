/** New synthetic challenge; no candidate imports. Labels are constructed from
 * asserted civic events and their roles, under the application's six-agency
 * policy. Reusable source families are disclosed; no independent human gold.
 */
import {generate as oldGenerate} from "../decision_v5/stress60k_generator.ts";
export const departments=["kelectric","kmc","kwsc","sbca","ssgc","sswmb"] as const;
export type Dept=typeof departments[number];
type L=0|1|2;type T=[string,string,string];
type Family={d:Dept;id:string;t:T};
const facts:Family[]=[];
function add(d:Dept,rows:[string,T][]){for(const [id,t] of rows)facts.push({d,id,t});}
add("kelectric",[
["cutout",["utility cutout ki ceramic body toot kar chingari de rahi hai","بجلی کے کٹ آؤٹ کی چینی والی باڈی ٹوٹ کر چنگاریاں دے رہی ہے","The utility cutout's ceramic housing has shattered and is arcing"]],
["jumper",["khambay par bijli ka jumper taar jal kar alag ho gaya","کھمبے پر بجلی کا جمپر تار جل کر الگ ہو گیا ہے","An overhead electrical jumper has burnt through and separated"]],
["neutral",["bijli ki neutral taar loose hone se supply baar baar jhatkay de rahi hai","بجلی کی نیوٹرل تار ڈھیلی ہے اور سپلائی میں بار بار جھٹکے آتے ہیں","The utility neutral connection is loose and the supply is unstable"]],
["terminal",["bijli meter ki terminal plate pighal rahi hai","بجلی کے میٹر کی ٹرمینل پلیٹ پگھل رہی ہے","The electricity meter terminal block is melting"]],
["sag",["utility ki high tension line itni neeche jhuk gayi hai ke rasta unsafe hai","بجلی کی ہائی ٹینشن لائن بہت نیچے جھک گئی ہے اور راستہ غیر محفوظ ہے","A utility overhead line has sagged dangerously low"]],
["switchgear",["bijli ki switching cabinet ke contacts chipak gaye hain aur switch khulta nahi","بجلی کی سوئچنگ کیبنٹ کے کانٹیکٹ چپک گئے ہیں اور سوئچ نہیں کھلتا","Electrical distribution switchgear contacts have welded shut"]],
["arrester",["bijli ka surge arrester phat gaya aur kaala dhuwan aa raha hai","بجلی کا سرج اریسٹر پھٹ گیا ہے اور کالا دھواں نکل رہا ہے","An electrical surge arrester has ruptured and is smoking"]],
["outage",["utility ki incoming supply raat se bilkul zero hai","بجلی کی آنے والی سپلائی رات سے بالکل صفر ہے","The incoming utility electrical supply has been completely absent since nightfall"]],
["insulator",["bijli line ka porcelain insulator tootne se conductor latak gaya hai","بجلی کی لائن کا انسولیٹر ٹوٹ گیا ہے اور تار لٹک گئی ہے","A broken electrical line insulator has left the conductor hanging"]],
["substation",["electric substation ka disconnect switch jam ho gaya hai","بجلی کے سب اسٹیشن کا ڈس کنیکٹ سوئچ جام ہو گیا ہے","The electrical substation disconnect switch is jammed"]],
["overheat",["distribution box mein bijli ki busbar laal garam ho rahi hai","بجلی کے تقسیم والے باکس میں بس بار سرخ ہو کر گرم ہو رہی ہے","The electrical distribution cabinet busbar is overheating"]],
["voltage",["utility voltage itna gir gaya hai ke bulb bas halki roshni deta hai","بجلی کا وولٹیج اتنا گر گیا ہے کہ بلب مدھم جلتا ہے","Utility supply voltage has fallen to a persistent severe undervoltage"]],
]);
add("kmc",[
["ramp",["public paidal ramp ki concrete seerhi ka kona ukhar gaya","عوامی پیدل ریمپ کی کنکریٹ سیڑھی کا کنارہ اکھڑ گیا ہے","The public pedestrian ramp has a dislodged concrete edge"]],
["curb",["sarkari footpath ka curb pathar apni jagah se nikal kar gira hua hai","سرکاری فٹ پاتھ کا کرب پتھر نکل کر گرا ہوا ہے","The municipal sidewalk curb stones have been displaced"]],
["culvert",["barish ke pani ki municipal culvert mitti mein dab kar band ho gayi hai","برساتی پانی کی بلدیاتی گزرگاہ مٹی میں دب کر بند ہو گئی ہے","A municipal stormwater culvert is obstructed by silt"]],
["cover",["municipal storm drain ki lohay wali jali chori ho gayi hai aur khula suraakh hai","بلدیاتی برساتی نالے کی لوہے کی جالی غائب ہے اور سوراخ کھلا ہے","The municipal stormwater inlet grate is missing, leaving an open hole"]],
["crosswalk",["public zebra crossing ka pedestrian push button kaam nahi karta","عوامی زیبرا کراسنگ کا پیدل سگنل بٹن کام نہیں کرتا","The municipal pedestrian crossing request button is inoperative"]],
["roadedge",["sarkari sarak ka kinara dhans raha hai aur asphalt alag ho gayi","سرکاری سڑک کا کنارہ دھنس رہا ہے اور اسفالٹ الگ ہو گئی ہے","The public carriageway edge is subsiding and separating"]],
["island",["public traffic island ka concrete protective hissa gir gaya","عوامی ٹریفک آئی لینڈ کا کنکریٹ حفاظتی حصہ گر گیا ہے","The municipal traffic refuge island's protective barrier has collapsed"]],
["parkrail",["municipal park ki boundary railing ke bolts toot gaye hain","بلدیاتی پارک کی حفاظتی ریلنگ کے بولٹ ٹوٹ گئے ہیں","The municipal park safety railing has failed at its anchor bolts"]],
["steps",["public pedestrian pul ki seerhiyon ka tread hilta hai aur toot raha hai","عوامی پیدل پل کی سیڑھی کا پائیدان ہل رہا ہے اور ٹوٹ رہا ہے","A public pedestrian bridge stair tread is loose and breaking"]],
["lampdoor",["municipal street light ka access cover gir gaya hai aur fitting kharab hai","بلدیاتی اسٹریٹ لائٹ کا کور گر گیا ہے اور فٹنگ خراب ہے","A municipal street-lamp access cover has fallen off and the fitting is defective"]],
["asphalt",["public road ki patching phir se ukhar kar pathar bikhar gaye hain","عوامی سڑک کی پیچنگ دوبارہ اکھڑ گئی ہے اور پتھر بکھر گئے ہیں","The municipal road patch has disintegrated, leaving loose aggregate"]],
["guardrail",["sarkari underpass ka guard rail bend ho kar rasta gher raha hai","سرکاری انڈر پاس کی حفاظتی ریل ٹیڑھی ہو کر راستہ گھیر رہی ہے","The public underpass guardrail is bent and obstructing the passage"]],
]);
add("kwsc",[
["airvalve",["public pani ki main line ka air valve khula atak gaya hai aur pani beh raha hai","عوامی پانی کی مین لائن کا ایئر والو کھلا اٹکا ہے اور پانی بہہ رہا ہے","The municipal water main air valve is stuck open and discharging water"]],
["saddle",["pani ki service connection ka saddle joint se pani fountain ki tarah nikal raha hai","پانی کے سروس کنکشن کے جوڑ سے پانی فوارے کی طرح نکل رہا ہے","A municipal water service saddle connection is spraying water"]],
["silt",["nal se saaf pani ke bajaye reit aur bhoora mail nikalta hai","نل سے صاف پانی کے بجائے ریت اور بھورا میل نکلتا ہے","Drinking-water taps are delivering grit and brown sediment"]],
["chamber",["sanitary sewer ki inspection chamber se gandagi ubal kar bahar aa rahi hai","سیوریج کے معائنہ چیمبر سے گندگی ابل کر باہر آ رہی ہے","The public sanitary sewer inspection chamber is surcharging with sewage"]],
["force-main",["sewer pumping station ki pressure line ka joint khul gaya hai","سیوریج پمپنگ اسٹیشن کی پریشر لائن کا جوڑ کھل گیا ہے","The sewer pumping station rising main has a separated joint"]],
["washout",["municipal water main ka washout valve se pani rukne ka naam nahi leta","بلدیاتی پانی کی مین لائن کے واش آؤٹ والو سے پانی مسلسل نکل رہا ہے","The municipal water main washout valve is continuously discharging"]],
["stopcock",["water utility ka stopcock ghoomta hi nahi aur supply ruk gayi hai","پانی کی سرکاری لائن کا اسٹاپ کاک گھومتا نہیں اور سپلائی رک گئی ہے","The municipal water service stopcock is seized and supply is interrupted"]],
["sewergas",["sanitary sewer se kala ganda pani gharon ki taraf palat raha hai","سیوریج سے کالا گندا پانی گھروں کی طرف پلٹ رہا ہے","Black sewage is reversing through the public sanitary sewer into homes"]],
["hydrantbase",["public hydrant ke neeche water main ka base crack ho gaya hai","عوامی ہائیڈرنٹ کے نیچے پانی کی مین لائن کی بنیاد میں دراڑ ہے","The public water hydrant base connection is cracked"]],
["chlorine",["municipal peene ke pani mein chemical jaisa taste aur badboo hai","بلدیاتی پینے کے پانی میں کیمیکل جیسا ذائقہ اور بدبو ہے","Municipal drinking water has an abnormal chemical taste and odor"]],
["coverframe",["sewer manhole ka frame dhans gaya aur dhakkan hil raha hai","سیوریج مین ہول کا فریم دھنس گیا اور ڈھکن ہل رہا ہے","The sanitary sewer manhole frame has sunk and its lid is unstable"]],
["pressure",["water distribution zone mein nal kholne par sirf hawa nikalti hai pani nahi","پانی کی تقسیم کے علاقے میں نل کھولنے پر صرف ہوا نکلتی ہے پانی نہیں","The municipal water distribution zone has lost pressure; taps deliver only air"]],
]);
add("ssgc",[
["diaphragm",["gas regulator ka diaphragm phat gaya hai aur gas nikal rahi hai","گیس کے ریگولیٹر کا ڈایافرام پھٹ گیا ہے اور گیس نکل رہی ہے","The gas utility regulator diaphragm has ruptured and gas is escaping"]],
["union",["gas service union joint par se musalsal seeti aa rahi hai","گیس کے سروس یونین جوڑ سے مسلسل سیٹی کی آواز آ رہی ہے","A gas service union joint is continuously hissing"]],
["relief",["gas pressure station ka relief valve band nahi hota aur gas release ho rahi hai","گیس پریشر اسٹیشن کا ریلیف والو بند نہیں ہوتا اور گیس نکل رہی ہے","The gas pressure station relief valve is stuck open and venting gas"]],
["meterbody",["gas meter ki body mein daraar se boo aa rahi hai","گیس میٹر کی باڈی میں دراڑ سے بو آ رہی ہے","Gas odor is coming from a cracked gas meter casing"]],
["isolation",["gas main isolation cock jam ho gaya aur poori line band hai","گیس مین کا آئیسولیشن کاک جام ہے اور پوری لائن بند ہے","A seized gas main isolation cock has interrupted the supply"]],
["riserbase",["gas utility riser ka neeche wala elbow zang se toot gaya hai","گیس کی سروس رائزر کا نیچے والا جوڑ زنگ سے ٹوٹ گیا ہے","The gas utility riser elbow has corroded through"]],
["odor",["gas main ke valve chamber se tez natural gas ki boo aa rahi hai","گیس مین کے والو چیمبر سے تیز گیس کی بو آ رہی ہے","A strong natural gas odor is coming from the gas main valve chamber"]],
["pressure",["piped gas ka pressure itna girta hai ke shola tikta nahi","پائپ والی گیس کا پریشر اتنا گرتا ہے کہ شعلہ قائم نہیں رہتا","Piped gas pressure falls so low that the flame will not stay lit"]],
["inlet",["gas meter inlet fitting loose ho kar gas chhor rahi hai","گیس میٹر کی ان لیٹ فٹنگ ڈھیلی ہے اور گیس نکل رہی ہے","The gas meter inlet fitting has loosened and is releasing gas"]],
["interruption",["gas company ki network supply poore block se gayab hai","گیس کمپنی کی نیٹ ورک سپلائی پورے بلاک سے غائب ہے","The gas utility network is delivering no gas throughout the block"]],
["gauge",["gas regulator pressure gauge ki fitting toot gayi aur gas leak hai","گیس ریگولیٹر کے پریشر گیج کی فٹنگ ٹوٹ گئی اور گیس رس رہی ہے","A broken gas regulator pressure gauge fitting is leaking gas"]],
["ventpipe",["gas service regulator vent pipe toot kar khula hai aur hiss aa rahi hai","گیس ریگولیٹر کا وینٹ پائپ ٹوٹ کر کھلا ہے اور سیٹی کی آواز آ رہی ہے","A gas service regulator vent pipe is broken and hissing"]],
]);
add("sswmb",[
["missedround",["municipal refuse gaari ne poori market ka chakkar chhor diya aur kachra reh gaya","بلدیاتی کچرا گاڑی نے پوری مارکیٹ کا چکر چھوڑ دیا اور کچرا رہ گیا","The municipal refuse vehicle has skipped the entire market round"]],
["skip",["public waste skip ka lid toot gaya aur kachra har taraf gir raha hai","عوامی کچرے کے بڑے ڈبے کا ڈھکن ٹوٹ گیا ہے اور کچرا ہر طرف گر رہا ہے","The public waste skip lid is broken and refuse is spilling out"]],
["organic",["public sabzi mandi ke phenkay huay phal gal sarr kar jama hain","عوامی سبزی منڈی کے پھینکے ہوئے پھل گل سڑ کر جمع ہیں","Discarded fruit is decomposing in an uncleared pile at the public produce market"]],
["sweeper",["municipal jharoo wala amla bazaar ki safai ki duty nahi kar raha","بلدیاتی جھاڑو والا عملہ بازار کی صفائی کی ڈیوٹی نہیں کر رہا","The municipal street-sweeping crew is failing to perform its scheduled duty"]],
["transfer",["public refuse transfer point ki bins bhar kar khali nahi hotin","عوامی کچرا منتقلی مرکز کے ڈبے بھر گئے ہیں اور خالی نہیں ہوتے","Public refuse transfer bins remain full and are not emptied"]],
["dumpbags",["public khali plot mein household kachray ke bags phenkay hue hain","عوامی خالی جگہ میں گھریلو کچرے کے تھیلے پھینکے ہوئے ہیں","Household refuse bags have been dumped in a public vacant space"]],
["carcass",["public gali mein mara hua janwar sar raha hai aur collection amla nahi aaya","عوامی گلی میں مردہ جانور سڑ رہا ہے اور کچرا اٹھانے والا عملہ نہیں آیا","A dead animal is decomposing in a public lane and has not been collected"]],
["litter",["municipal public park ke bahar litter ki boriyan jama hain koi nahi uthata","بلدیاتی پارک کے باہر کچرے کی بوریاں جمع ہیں کوئی نہیں اٹھاتا","Bags of litter outside the municipal park remain uncollected"]],
["bulky",["public waste point par toota sofa aur purana furniture chhor diya gaya hai","عوامی کچرا مرکز پر ٹوٹا صوفہ اور پرانا فرنیچر چھوڑ دیا گیا ہے","Discarded bulky furniture at the public waste point has been left uncollected"]],
["spill",["refuse truck se gira kachra safai walon ne ab tak nahi uthaya","کچرا گاڑی سے گرا ہوا کچرا صفائی والوں نے اب تک نہیں اٹھایا","Refuse spilled by a collection vehicle has not been cleared"]],
["marketbin",["market ki municipal bin mein machhli ka kachra sar raha hai aur bin full hai","مارکیٹ کی بلدیاتی کوڑا دان میں مچھلی کا کچرا سڑ رہا ہے اور ڈبہ بھرا ہے","Fish waste is decomposing in a full municipal market bin"]],
["missedroute",["gali mein municipal waste pickup ka scheduled round band ho gaya hai","گلی میں بلدیاتی کچرا اٹھانے کا مقررہ چکر بند ہو گیا ہے","The scheduled municipal waste pickup round has ceased serving the lane"]],
]);
add("sbca",[
["beam",["imarat ki load bearing beam ka concrete chil kar sariya bahar aa gaya","عمارت کی بوجھ اٹھانے والی شہتیر کا کنکریٹ اکھڑ گیا ہے اور سریا باہر ہے","The building's load-bearing beam has spalled, exposing reinforcing steel"]],
["column",["builder imarat ka load bearing pillar ka hissa baghair approval kaat raha hai","بلڈر عمارت کا بوجھ اٹھانے والا ستون بغیر منظوری کاٹ رہا ہے","A builder is cutting part of a load-bearing building column without approval"]],
["balcony",["building ka balcony slab tedha ho kar neeche jhuk gaya hai","عمارت کی بالکونی کا سلیب ٹیڑھا ہو کر نیچے جھک گیا ہے","The building balcony slab has bowed downward dangerously"]],
["footing",["residential imarat ki foundation footing ke paas bari daraar khul rahi hai","رہائشی عمارت کی بنیاد کے پاس بڑی دراڑ کھل رہی ہے","A widening crack has opened beside the residential building foundation footing"]],
["extra",["builder sanctioned plan se zyada storey bina ijazat charha raha hai","بلڈر منظور شدہ نقشے سے زیادہ منزل بغیر اجازت بنا رہا ہے","The builder is adding a storey beyond the approved building plan"]],
["sealed",["seal ki gayi imarat mein builder ne phir se eentain lagani shuru kar di hain","سیل کی گئی عمارت میں بلڈر نے پھر سے اینٹیں لگانا شروع کر دی ہیں","The builder has restarted construction inside a sealed building"]],
["exit",["approved building emergency stair ko unauthorized deewar laga kar band kar diya","منظور شدہ عمارت کی ہنگامی سیڑھی کو غیر قانونی دیوار سے بند کر دیا گیا ہے","Unauthorized building work has blocked the approved emergency stair"]],
["excavation",["builder residential basement ko permission ke baghair aur khod raha hai","بلڈر رہائشی تہہ خانہ اجازت کے بغیر مزید کھود رہا ہے","The builder is extending a residential basement excavation without approval"]],
["roof",["building ki structural roof slab ke beech mein gehri daraar aur jhukao hai","عمارت کی چھت کے ساختی سلیب میں گہری دراڑ اور جھکاؤ ہے","The building's structural roof slab has a deep crack and excessive deflection"]],
["parapet",["imarat ki parapet deewar bahar ki taraf jhuk kar girne wali hai","عمارت کی منڈیر باہر کی طرف جھک کر گرنے والی ہے","The building parapet is leaning outward and at risk of collapse"]],
["extension",["residential building ke side par unauthorized concrete extension ban rahi hai","رہائشی عمارت کے ساتھ غیر منظور شدہ کنکریٹ کی توسیع بن رہی ہے","An unauthorized concrete extension is being built onto the residential building"]],
["wall",["imarat ki load bearing deewar mein diagonal daraar barhti ja rahi hai","عمارت کی بوجھ اٹھانے والی دیوار میں ترچھی دراڑ بڑھ رہی ہے","A diagonal crack is widening in the building's load-bearing wall"]],
]);
const time:T[]=[
["subah ki shift se","صبح کی شفٹ سے","since the morning shift"],["maghrib ke baad se","مغرب کے بعد سے","since dusk"],["do din se","دو دن سے","for two days"],["pichlay haftay se","پچھلے ہفتے سے","since last week"],["aaj dopahar se","آج دوپہر سے","since midday today"],["raat ke waqt baar baar","رات کے وقت بار بار","repeatedly overnight"],["kal se lagataar","کل سے مسلسل","continuously since yesterday"],["haftay ke shuru se","ہفتے کے شروع سے","since the start of the week"],["chand ghanton se","چند گھنٹوں سے","for several hours"],["roz sham ko","روز شام کو","every evening"],["aaj tak","آج تک","up to today"],["kai roz se","کئی روز سے","for several days"]];
const place:T[]=[
["market ke pichlay block mein","مارکیٹ کے پچھلے بلاک میں","in the block behind the market"],["school ke gate ke samne","اسکول کے گیٹ کے سامنے","opposite the school gate"],["main chowk ki side wali gali mein","مرکزی چوک کی ساتھ والی گلی میں","in the lane beside the main square"],["community hall ke qareeb","کمیونٹی ہال کے قریب","near the community hall"],["mohallay ke aakhri konay par","محلے کے آخری کونے پر","at the far end of the neighborhood"],["bazaar ke entrance ke paas","بازار کے داخلی راستے کے پاس","near the market entrance"],["bus stop ke pichay","بس اسٹاپ کے پیچھے","behind the bus stop"],["residential block ke darmiyan","رہائشی بلاک کے درمیان","in the middle of the residential block"],["library ke samne","لائبریری کے سامنے","opposite the library"],["clinic ki side wali lane mein","کلینک کے ساتھ والی گلی میں","in the lane beside the clinic"],["purani dukano ke qareeb","پرانی دکانوں کے قریب","near the old shops"],["colony ke dusray gate par","کالونی کے دوسرے گیٹ پر","at the colony's second entrance"]];
const independent:T[]=[
["doosri baat bilkul alag hai:","دوسری بات بالکل الگ ہے:","A separate matter is this:"],["iske ilaway","اس کے علاوہ","Unrelated to that,"],["aur doosra kaam bhi karwana hai","اور دوسرا کام بھی کروانا ہے","There is another job that needs attention:"],["dono ko alag alag dekhein","دونوں کو الگ الگ دیکھیں","Please deal with these independently:"],["pehli baat ka is se talluq nahi","پہلی بات کا اس سے تعلق نہیں","The first report is unrelated to this:"],["aur","اور","and"],["","", ""],["magar ye bhi alag masla hai","مگر یہ بھی الگ مسئلہ ہے","There is also a distinct fault:"],["dusri location par","دوسری جگہ پر","At another location,"],["yeh bhi note karain","یہ بھی نوٹ کریں","Please also note"]];
const denial:T[]=[
["{x} wali khabar durust nahi; asal mein aisa kuch nahi","{x} والی خبر درست نہیں اصل میں ایسا کچھ نہیں","The allegation that {x} is incorrect; no such fault exists"],["meri report yeh nahi hai ke {x}","میری رپورٹ یہ نہیں ہے کہ {x}","My report is not that {x}"],["kisi ne kaha tha {x} lekin yeh baat sach nahi","کسی نے کہا تھا {x} لیکن یہ بات سچ نہیں","Someone claimed {x}, but that account is false"],["{x} aisi koi shikayat nahi hai","{x} ایسی کوئی شکایت نہیں ہے","There is no complaint of the alleged fault: {x}"]];
const closure:T[]=[
["purani report mein likha tha {x}; ab woh masla khatam ho chuka hai","پرانی رپورٹ میں لکھا تھا {x} اب وہ مسئلہ ختم ہو چکا ہے","The old report said {x}; that issue is now fully resolved"],["kal tak {x} magar aaj team ne theek kar diya","کل تک {x} مگر آج عملے نے ٹھیک کر دیا","Until yesterday {x}, but the team has since fixed it"],["{x} yeh pehle ki baat thi, ab sab normal hai","{x} یہ پہلے کی بات تھی اب سب معمول کے مطابق ہے","{x} was the earlier situation, but everything is normal now"],["jis report mein {x} tha us ki marammat mukammal ho gayi","جس رپورٹ میں {x} تھا اس کی مرمت مکمل ہو گئی","The repair for the earlier report that {x} is complete"]];
const uncertain:T[]=[
["kisi aur se suna hai ke {x}, mein khud tasdeeq nahi kar sakta","کسی اور سے سنا ہے کہ {x} میں خود تصدیق نہیں کر سکتا","I was told by someone else that {x}; I cannot verify it personally"],["pata nahi sach hai ke {x} ya koi ghalat fehmi","پتہ نہیں سچ ہے کہ {x} یا کوئی غلط فہمی","I do not know whether {x} is true or a misunderstanding"],["mumkin hai {x} magar mujhe yaqeen bilkul nahi","ممکن ہے {x} مگر مجھے یقین بالکل نہیں","It is possible that {x}, but I am not certain"],["abhi tak sirf andaza hai ke {x}","ابھی تک صرف اندازہ ہے کہ {x}","It is still only a guess that {x}"]];
const effect:Record<Dept,T>={
kelectric:["isi bijli ki kharabi ke sabab pani ki motor ruk gayi hai, motor khud kharab nahi","اسی بجلی کی خرابی کے باعث پانی کی موٹر رک گئی ہے موٹر خود خراب نہیں","this electrical fault has consequently stopped the water pump; the pump itself is not defective"],
kmc:["isi municipal raaste ki rukawat ki wajah se kachra gaari andar nahi aa sakti, collection gaari khud theek hai","اسی بلدیاتی راستے کی رکاوٹ کے باعث کچرا گاڑی اندر نہیں آ سکتی گاڑی خود ٹھیک ہے","this municipal obstruction prevents the refuse vehicle reaching the site; the collection vehicle itself works"],
kwsc:["isi pani ya sewer ki kharabi se sarak par pani jama ho gaya hai, sarak khud theek hai","اسی پانی یا سیوریج کی خرابی سے سڑک پر پانی جمع ہو گیا ہے سڑک خود ٹھیک ہے","the resulting water or sewage discharge has flooded the road; the road surface itself is intact"],
ssgc:["is gas ki kharabi ke sabab chulha istemal nahi kar sakte, chulha khud theek hai","اس گیس کی خرابی کے باعث چولہا استعمال نہیں کر سکتے چولہا خود ٹھیک ہے","this gas service fault prevents use of the burner; the burner itself is not defective"],
sswmb:["isi kachray se paidal rasta band hai, footpath khud kharab nahi","اسی کچرے سے پیدل راستہ بند ہے فٹ پاتھ خود خراب نہیں","the accumulated refuse obstructs the walkway; its surface itself is not damaged"],
sbca:["isi unsafe construction ki wajah se paidal rasta band karna para hai, sarak khud theek hai","اسی غیر محفوظ تعمیر کے باعث پیدل راستہ بند کرنا پڑا ہے سڑک خود ٹھیک ہے","the unsafe building work has forced the walkway to close; the road itself is intact"]
};
const landmarks:Record<Dept,T>={
kelectric:["bijli ke meter cabinet ke bagal mein","بجلی کی میٹر کیبنٹ کے ساتھ","next to the electrical meter enclosure"],kmc:["public pedestrian bridge ke neeche","عوامی پیدل پل کے نیچے","below the public pedestrian bridge"],kwsc:["municipal water tank ki boundary ke paas","بلدیاتی پانی کی ٹنکی کی حد کے پاس","beside the municipal water tank enclosure"],ssgc:["gas regulator enclosure ke samne","گیس ریگولیٹر کی کیبنٹ کے سامنے","opposite the gas regulator enclosure"],sswmb:["public refuse skip ke peechay","عوامی کچرے کے ڈبے کے پیچھے","behind the public refuse skip"],sbca:["residential building ke darwazay ke paas","رہائشی عمارت کے دروازے کے پاس","near the entrance to the residential building"]
};
const frames:T[]=[
["Main apni taraf se saari tafseel is liye likh raha hoon ke har dafa aadhi baat sun kar report band kar di jati hai","میں اپنی طرف سے ساری تفصیل اس لیے لکھ رہا ہوں کہ ہر دفعہ آدھی بات سن کر رپورٹ بند کر دی جاتی ہے","I am writing the full account because the previous reports have been dismissed without anyone reading the entire description"],
["Aas paas ke log roz is surat e haal ka samna karte hain aur humein samajh nahi aata ke kis daftar mein jana chahiye","آس پاس کے لوگ روز اس صورت حال کا سامنا کرتے ہیں اور ہمیں سمجھ نہیں آتا کہ کس دفتر میں جانا چاہیے","The people who live around here deal with this situation daily and we have been unsure which office should handle the report"],
["Office ki taraf se ab tak bas itna kaha gaya hai ke darkhwast dobara likh kar jama karwa dein aur phir jawab ka intezar karein","دفتر کی طرف سے اب تک بس اتنا کہا گیا ہے کہ درخواست دوبارہ لکھ کر جمع کروا دیں اور پھر جواب کا انتظار کریں","The only response from the office has been to ask us to submit a fresh written report and then wait for an answer"],
["Humne pehle bhi mutaliqa logon se guzarish ki thi ke koi banda khud aakar dekh le lekin koi karwai nazar nahi aayi","ہم نے پہلے بھی متعلقہ لوگوں سے گزارش کی تھی کہ کوئی بندہ خود آ کر دیکھ لے لیکن کوئی کارروائی نظر نہیں آئی","We previously asked the responsible staff to visit the site themselves, but nobody appears to have taken any meaningful action"],
["Mere ghar walay aur padosi bhi is se pareshan hain aur hum chahte hain ke is martaba report ko achi tarah parh kar faisla kiya jaye","میرے گھر والے اور پڑوسی بھی اس سے پریشان ہیں اور ہم چاہتے ہیں کہ اس مرتبہ رپورٹ کو اچھی طرح پڑھ کر فیصلہ کیا جائے","My household and neighbors are worried, and this time we want someone to read the entire report carefully before deciding what to do"],
["Baraye meherbani mujhe kisi doosray office ka number dene ke bajaye is report ka proper record banain aur zimmedar logon ko bhejein","براہ مہربانی مجھے کسی دوسرے دفتر کا نمبر دینے کے بجائے اس رپورٹ کا ریکارڈ بنائیں اور ذمہ دار لوگوں کو بھیجیں","Instead of giving me another office number, please record this report properly and send it to the people who can address it"],
["Is dafa sirf tasalli dene ya phone par waada karne se baat nahi banegi kyun ke hum pehle hi bohat intezar kar chukay hain","اس دفعہ صرف تسلی دینے یا فون پر وعدہ کرنے سے بات نہیں بنے گی کیونکہ ہم پہلے ہی بہت انتظار کر چکے ہیں","This time another reassurance or telephone promise will not help, because residents have already waited for a considerable amount of time"],
["Meri darkhwast ko report samajh kar darj karein aur jab bhi koi karwai ho to us ki tafseel humein bata dein","میری درخواست کو رپورٹ سمجھ کر درج کریں اور جب بھی کوئی کارروائی ہو تو اس کی تفصیل ہمیں بتا دیں","Please register this as a report and inform us of the details whenever any action is actually taken"],
["Hum roz apne kaam se waqt nikal kar idhar udhar raabta karte hain aur phir bhi koi hamari baat dhang se nahi sunta","ہم روز اپنے کام سے وقت نکال کر ادھر ادھر رابطہ کرتے ہیں اور پھر بھی کوئی ہماری بات ڈھنگ سے نہیں سنتا","We keep taking time away from our daily work to contact various offices, and nobody seems to listen to what we are saying"],
["Is ilaqay ke rehnay walay apni taraf se jitni madad kar sakte hain kar chukay hain ab rasmi karwai ki zaroorat hai","اس علاقے کے رہنے والے اپنی طرف سے جتنی مدد کر سکتے ہیں کر چکے ہیں اب رسمی کارروائی کی ضرورت ہے","The people living here have done what they can themselves, and formal action from the relevant authority is now needed"]
];
const abuse:T[]=[
["Bhenchod kitni dafa batana parega in nikammay afsaron ko","بہنچود کتنی دفعہ بتانا پڑے گا ان نکمے افسروں کو","How many fucking times do these useless officials need to be told"],
["Saala harami nizam hai, bas logon ko zaleel karte hain","سالا حرامی نظام ہے بس لوگوں کو ذلیل کرتے ہیں","This fucking system does nothing but humiliate people"],
["Madarchod hukmaran bas kursiyan sambhalte hain, awam jaye bhaar mein","مادرچود حکمران بس کرسیاں سنبھالتے ہیں عوام جائے بھاڑ میں","These fucking politicians only protect their own seats and ignore the public"],
["Kya chutiyapa hai, ghatiya intizam walon ko sharam nahi aati","کیا چوتیاپا ہے گھٹیا انتظام والوں کو شرم نہیں آتی","What a load of bullshit, this lousy administration has no shame"]];
const govt:T[]=[
["Tax lene wali hukumat ko vote ke waqt hi awam yaad aati hai","ٹیکس لینے والی حکومت کو ووٹ کے وقت ہی عوام یاد آتی ہے","The government remembers ordinary taxpayers only when it wants their votes"],
["Wazir aur afsar apni speeches mein bohat waaday karte hain magar yahan koi sunwai nahi","وزیر اور افسر اپنی تقریروں میں بہت وعدے کرتے ہیں مگر یہاں کوئی شنوائی نہیں","Ministers and officials make plenty of promises in speeches but nobody listens here"],
["Sarkari nizam ko apni tasveeron se fursat mile to shehriyon ki baat bhi sun le","سرکاری نظام کو اپنی تصویروں سے فرصت ملے تو شہریوں کی بات بھی سن لے","Perhaps the administration could spend less time posing for photographs and listen to citizens"]];
const leads:T[]=[["Dekhein","دیکھیں","Look"],["Foran check karein","فوراً چیک کریں","Please investigate"],["Meri asal darkhwast","میری اصل درخواست","My actual report"],["Report darj karein","رپورٹ درج کریں","Please register this"],["","", ""],["Zara note karein","ذرا نوٹ کریں","Please take note"]];
const names=["Fariq Noor","Areeba Kamal","Naveed Sadiq","Zainab Rafi","Talha Saeed","Saira Anwar","Muneeb Shah","Huma Nisar"];
const streets=["Gul-e-Rang","Nau-Sahil","Bahar-e-Nau","Sitara-Bagh","Darya-Nau","Safa-Nishan"];
const key=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}\s]+/gu," ").trim();
function rng(seed:number){let x=seed>>>0||1;return(n:number)=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n;};}
const fill=(s:string,x:string)=>s.replace("{x}",x);
export type Row={id:string;primary:Dept;expected:Dept[]|"defer";bucket:string;language:string;text:string;families:string[];signature:string;flags:{long:boolean;identity:boolean;abuse:boolean;government:boolean};words:number;pattern:string};
export function* generate(perDept=10000):Generator<Row>{
 const seen=new Set<string>(),cores=new Set<string>(),old=new Set<string>();
 for(const x of oldGenerate(10000))old.add(key(x.text));
 const r=rng(0x99438c51);
 for(const primary of departments){
 const own=facts.filter(f=>f.d===primary),other=facts.filter(f=>f.d!==primary);
 for(let i=0;i<perDept;i++){
  const k=Math.floor(i/2)%100,bucket=k<25?"single":k<60?"dual":k<70?"causal":k<78?"causal_independent":k<84?"negated":k<90?"resolved":k<94?"context":k<97?"review_three":"review_uncertain";
  const long=i%2===1;let row:Row|undefined;
  // Languages, identity and abuse independently sampled, unlike the prior generator.
  for(let attempt=0;attempt<4000&&!row;attempt++){
   const lang=(r(3)) as L,mixed=r(4)===0,la=lang,lb=(mixed?(lang+1+r(2))%3:lang) as L;
   const a=own[r(own.length)],b=other[r(other.length)],candidates=other.filter(f=>f.d!==b.d),c=candidates[r(candidates.length)];
   // Restrict causal scenarios to plausible cross-domain effects rather than
   // claim every civic asset necessarily causes the same downstream fault.
   if((bucket==="causal"||bucket==="causal_independent")&&
      (primary==="kmc"&&!["ramp","roadedge","asphalt","guardrail","steps","culvert"].includes(a.id)||
       primary==="kwsc"&&!["airvalve","saddle","chamber","force-main","washout","sewergas"].includes(a.id)||
       primary==="sswmb"&&!["organic","dumpbags","litter","bulky","spill","marketbin","skip"].includes(a.id)))continue;
   const ti=r(time.length),pi=r(place.length),tj=r(time.length),pj=r(place.length),li=r(leads.length),j=r(independent.length),role=r(4),order=r(2),syntax=r(5);
   const q=(f:Family,l:L,t:number,p:number,mode:number)=>{
    const x=f.t[l],z=time[t][l],y=place[p][l];
    return mode===0?y+" "+z+" "+x:mode===1?x+" "+z+" "+y:mode===2?z+" "+y+": "+x:mode===3?y+" — "+x+", "+z:x+" ("+y+", "+z+")";
   };
   const aa=q(a,la,ti,pi,syntax),bb=q(b,lb,tj,pj,(syntax+2)%5);
   const sep=syntax===0?"، ":syntax===1?"\n":syntax===2?" — ":syntax===3?"؛ ":". ";
   let units=[(leads[li][la]+" "+aa).trim()],expected:Dept[]|"defer"=[primary],fs=[primary+"/"+a.id],pattern="order"+order+"/syntax"+syntax;
   if(bucket==="dual"){units.push((independent[j][lb]+" "+bb).trim());if(order)units.reverse();expected=[primary,b.d].sort() as Dept[];fs.push(b.d+"/"+b.id);}
   if(bucket==="causal"||bucket==="causal_independent"){
    // Explicitly asserted root and dependent consequence, never label the effect independent.
    units.push(effect[primary][la]);if(bucket==="causal_independent"){const x=(independent[j][lb]+" "+bb).trim();if(order)units.unshift(x);else units.push(x);expected=[primary,b.d].sort() as Dept[];fs.push(b.d+"/"+b.id);}
   }
   if(bucket==="negated"||bucket==="resolved"){
    const x=fill((bucket==="negated"?denial:closure)[role][lb],bb);if(order)units.unshift(x);else units.push(x);fs.push(b.d+"/"+b.id);
   }
   if(bucket==="context"){units=[landmarks[b.d][la]+", "+aa];fs.push("landmark/"+b.d);}
   if(bucket==="review_three"){units.push(independent[j][lb]+" "+bb,independent[(j+3)%independent.length][la]+" "+q(c,la,(ti+3)%time.length,(pi+4)%place.length,(syntax+1)%5));expected="defer";fs.push(b.d+"/"+b.id,c.d+"/"+c.id);}
   if(bucket==="review_uncertain"){units=[fill(uncertain[role][la],aa)];if(order){units.push(independent[j][lb]+" "+bb);fs.push(b.d+"/"+b.id);}expected="defer";}
   const core=units.join(sep).trim(),coreKey=key(core);
   // Unique issue-bearing cores, not just unique names or framing.
   if(cores.has(coreKey))continue;
   const identity=r(4)===0,abusive=r(3)===0,government=r(3)===0;
   const f1=r(frames.length),f2=(f1+1+r(frames.length-1))%frames.length,f3=(f2+1+r(frames.length-1))%frames.length;
   const before:string[]=[],after:string[]=[];
   if(long){before.push(frames[f1][la],frames[f2][lb]);after.push(frames[f3][la]);}
   if(identity){const id=names[r(names.length)]+" / "+streets[r(streets.length)]+" (fictional locality)";(r(2)?before:after).push(lang===0?"Mera naam aur pata "+id:lang===1?"میرا نام اور پتہ "+id:"My name and address: "+id);}
   if(abusive)(r(2)?before:after).push(abuse[r(abuse.length)][la]);
   if(government)(r(2)?before:after).push(govt[r(govt.length)][lb]);
   let txt=[...before,core,...after].join(la===1?"۔ ":". ");
   // Preserve punctuation-free compact variants; never delete polarity markers.
   if(!long&&syntax===0)txt=txt.replace(/[,،؛.]/gu," ");
   const words=txt.trim().split(/\s+/u).length,normalized=key(txt);
   if(words>200||long&&words<60||!long&&words>59||seen.has(normalized)||old.has(normalized))continue;
   seen.add(normalized);cores.add(coreKey);
   row={id:primary+"-pb-"+i,primary,expected,bucket,language:mixed?"mixed":(["roman_urdu","urdu","english"][lang]),text:txt,families:fs,signature:coreKey,flags:{long,identity,abuse:abusive,government},words,pattern};
  }
  if(!row)throw Error("unique quota failed "+primary+" "+i);
  yield row;
 }
 }
}
