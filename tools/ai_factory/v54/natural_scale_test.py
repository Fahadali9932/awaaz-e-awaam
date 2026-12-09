"""New natural-style evaluation. Hand authored before training; never fitted."""
from natural_citizen_spans import parse
SINGLES={
"kelectric":[
"Salam sir me raat ko duty se aya hu [ghar me light kal dopahar se gayi hui hai] kisi ne complaint ka jawab bhi nahi diya",
"yar ye kya scene hai [har thori der me bijli ati hai aur phir chali jati hai] computer pe kaam bhi nahi kar pa raha",
"sir please kisi ko bhej den [hamare area ka transformer se dhuan nikal raha hai aur bijli band hogai] log bahar kharay hain",
"assalamualaikum me yahan kiraye pe rehta hu [ghar me light ka voltage kabhi bohot zyada hojata hai kabhi bilkul kam] dar hai saman na jal jaye",
"bhai hum bill bhi pura dete hain [hamari street ke sab gharon me aik sath bijli chali gai thi abhi tak nhi ayi] kab tak intezar karen",
"sir me ne pani ki tanki bhar li thi uska masla nahi [magar bijli ka phase kal se band hai] zara check karwa den",
"yaar koi to help karo [bijli ka khamba gir gaya aur wires road par pari hain] bachay idhar se school jate hain",
"hello sir [bijlee ki main cable se spark nikal rahe hain] police wale bhi kharay thay magar abhi tak koi department se nhi aya",
"me ne bill ka screenshot bhi bheja tha [meter tak supply hi nahi pahunch rahi hai] har dafa kehte hain thori der me ajayegi",
"bhai [puri gali ki light raat se band hai sab ke ups bhi jawab de gaye] ab to mobile bhi off hone wala hai"
],
"kmc":[
"salam sir main roz is raste se kaam pe jata hu [hamari road pe itne gadday hogye hain ke bike chalana mushkil hai] please kuch karwa den",
"yar in logo ko kuch nazar nahi ata [gali ki road bilkul ukhar gai hai jagah jagah se] 2 saal se yahi hal hai",
"bhai kal meri ammi gir gai thi [road ke side wala footpath toota para hai] aap logo se request hai usko theek karen",
"sir [hamari street me jo lights lagi hain unme se ek bhi nahi jal rahi] ghar ki light ka masla nahi hai rat ko bachay bahar nikalte hain",
"assalamualaikum [barish ka pani main road pe abhi tak khara hai barsati nala mitti se band hai] school jane ka rasta band hogya hai",
"bhai pani ki pipe repair ho chuki hai [magar road ka hissa jo khoda tha wo wapis nahi banaya] roz koi na koi girta hai",
"yar ye kya bakwas hai [public pul ki side wali railing toot kar neeche latak rahi hai] koi bara hadsa ho sakta hai",
"hello sir me market ke qareeb rehta hu [sarak beech se dhans gai hai] gaariyan bohot mushkil se guzar rhi hain",
"sir [gali me road ke pathar nikal gaye hain aur puri satah kharab hai] koi banda check bhi nhi krta",
"bhai school ke bahar [paidal chalne wala rasta toot chuka hai] roz bachon ko road pe chalna parta hai hamari baat sunen"
],
"kwsc":[
"assalam o alaikum bhai [hamari taraf pani ki supply pichle 5 din se nahi ayi] ham log tanker ke paise kahan se layen",
"yar me roz subha uth ke tanki dekhta hu [nal se paani ki aik boond bhi nahi arhi] bohot tang agye hain",
"sir [nal ka pani ajeeb peelay rang ka arha hai aur badboo bhi hai] ghar me sab isi se nahate hain please check karen",
"bhai [hamari gali ka gutter overflow kar rha hai aur ganda pani ghar ke andar tak agya] kal se phone kar rhe hain",
"sir bijli chal rhi hai pump bhi theek hai [lekin water board ki supply me pressure hi nahi hai] ghar me tanki khali pari hai",
"me yahan ka rehne wala hu [pani wali bari pipe se musalsal pani bahar nikal raha hai] aap koi banda bhejein",
"yar government wale so rahe hain kya [sewer ka pani bathroom se wapis aa raha hai aur main gutter jam hai] ghar me betha nhi jata",
"salam [hamari street me gutter ka cover chori hogya hai] raat ko wahan se guzarte hue bohot dar lagta hai",
"hello sir [pani jo ghar me arha hai usme kali kali mitti arhi hai] bachon ko peene ke liye bottle mangwani parti hai",
"bhai kal tak sab theek tha [ab nal kholne par thora sa pani ata hai phir band hojata hai] puray area ka yahi masla hai"
],
"ssgc":[
"salam sir [hamari taraf gas kal dopahar se nahi ayi] ghar me sab bahar se khana kha rhe hain",
"yar subha se wait kar rha hu [sui gas ka pressure bohot low hai chulha jal hi nahi raha] koi bata do kab theek hoga",
"sir jaldi kisi ko bhejen [hamare meter ke neeche se gas nikal rahi hai] humne ghar ka valve band krdia hai",
"bhai [street me gas wali pipe ke pas bohot tez gas ki smell hai] raste se guzarna bhi dar lag raha hai",
"me job se late ata hu [raat 9 baje se gas band hojati hai] bill to har month ata hai kuch to karo",
"light bhi hai pani bhi hai [lekin ghar me gas nhi arhi 2 roz se] aap logo ko kal bhi bataya tha",
"hello sir [mohallay ki gas ki main line damage hogai hai aur supply ruk gai] kal koi aya tha phir chala gaya",
"yar Allah ka wasta [chulhe pe gas itni kam arhi hai ke aik roti bhi nahi ban rhi] bachay wait kar rahe hain",
"sir [meter ke regulator se gas leak horhi hai] kisi ko bolen inspect kare hum bohot pareshan hain",
"bhai ghar me cylinder nahi hai [sui gas ka connection hai usme supply bilkul band hai] koi hamari bhi sun le"
],
"sswmb":[
"Assalamualaikum sir [ghar ke samne kachre ka bohot bara dher jama hai] smell ki waja se khirki bhi nahi khol sakte",
"yar kahan hain safai wale [kachra uthany wali gaari pichlay jumay se nahi ayi] puri gali gandagi se bhari pari hai",
"bhai me market me kaam krta hu [wahan ka public dustbin bhar ke bahar kachra gir raha hai] kisi ne khali nahi kiya",
"sir me har roz subha yahan se guzarta hu [gali me koora para rehta hai safai wala aata hi nahi] kuch karen",
"yar [hamare ghar ke pas mara hua janwar 2 din se para hai koi utha nahi rha] bohot smell hai",
"pani ka issue hal hogya tha [lekin public kachra point se koora abhi tak collect nahi kiya] please team bhejein",
"hello sir [road ke kone pe log kachra phenk rhe hain dher barhta jarha hai koi collection nahi horhi] hum boht tang hain",
"bhai [hamari street me waste wali gari nahi ati isi liye logon ke kachre ke bag bahar paray hain] machar bohot hogye hain",
"sir me ne pehle bhi kaha tha [dukan ke bahar public bin ka sara kachra phail gaya hai] koi jawab nahi deta",
"yaar [school ke gate ke paas kachra jama rehta hai aur koi safai nahi krta] bachay isi raste se jate hain"
],
"sbca":[
"salam sir me family ke sath flat me rehta hu [upar wala malik bina permission aur floor bana raha hai] hamari baat koi nhi sunta",
"yar [hamari building ka main pillar tootna shuru hogya hai usme bohot bari crack hai] koi inspection karwao",
"bhai me ne builder se baat ki thi [wo approved map ke ilawa extra rooms bana raha hai] kehta hai jo karna hai karlo",
"sir [barabar wali building ki khudai ki waja se hamare ghar ki foundation damage horhi hai] raat ko neend nahi ati",
"hello [plaza ki chhat neeche ko jhuk rhi hai girne ka risk hai] wahan roz bohot log ate hain pls check karen",
"me yahan purana rehne wala hu [bina approval poori extra manzil khari kar di hai] koi authority wala dekhne nahi aya",
"yaar [dukan ke liye building ka support wala column kaat diya hai] upar family rehti hai koi roke inko",
"sir road pe koi problem nahi [uske sath wali building ki deewar bahar ki taraf jhuk rhi hai] darr lagta hai gir na jaye",
"assalam o alaikum [construction ke liye bina manzoori basement bana rhe hain] barabar me hamara ghar hai koi inspection kare",
"bhai [hamari building ke pillar ka concrete toot ke neeche gir raha hai andar se loha nazar arha hai] malik bolta hai kuch nahi hoga"
]}
# No test examples or test labels are consulted for training or policy selection.
CONTROLS=[
("dual",["kelectric","kwsc"],"salam sir kal se hamari bijli band hai aur iske ilawa pani ki main pipe bhi phat gai hai do alag maslay hain"),
("dual",["ssgc","sswmb"],"bhai ghar ki gas nahi arhi aur gali se kachra bhi 4 din se nahi uthaya ye dono maslay theek karwa den"),
("dual",["kmc","sbca"],"road pe gaddhe bohot hain aur uske sath wali building ka pillar bhi toot raha hai dono ki inspection chahiye"),
("dual",["kelectric","ssgc"],"yar hamare ghar me light bhi nhi arhi aur gas bhi band hai subha se kuch karo"),
("dual",["kwsc","sswmb"],"hamari gali ka gutter overflow kar rha hai aur kachra uthany wali gaari bhi nahi ati"),
("dual",["kmc","kwsc"],"sir road pe bare gadday hain aur alag se ghar me pani ki supply band hai"),
("dual",["sbca","kelectric"],"hamari building ka support pillar toot raha hai aur gali ka bijli ka transformer bhi kharab hai"),
("dual",["ssgc","kwsc"],"sir gas ka pressure boht kam hai aur nal me ganda pani arha hai"),
("dual",["kmc","sswmb"],"bhai road tuti pari hai aur ghar ke bahar kachre ka dher bhi nahi uthaya"),
("review",[],"sir light chali gai thi magar ab wapis aa gai hai koi issue nahi shukriya"),
("review",[],"yar hamare yahan bohot masla hai koi phone uthao"),
("review",[],"bhai mujhe bank ke card ka issue hai atm se paisay nahi nikle"),
("review",[],"pani aur light dono arhe hain gas bhi theek hai bas check kr rha tha"),
("review",[],"sir pipe phat gai hai magar pata nahi kis cheez ki pipe hai"),
("review",[],"ghar me light nhi arhi gas band hai aur pani bhi nahi aa raha teeno maslay hain"),
("review",[],"road tuti hai kachra nahi uth raha aur samne wali building me illegal floor ban raha hai"),
("review",[],"sir koi keh rha hai gas leak hai koi keh rha hai nahi pata nahi kya sach hai check karen"),
("review",[],"yar kal complaint ki thi road ki ab road ban gai hai shukriya")
]
def rows():
    ret=parse(SINGLES,"scale-test")
    for j,(bucket,ds,t) in enumerate(CONTROLS):
        ret.append({"id":f"scale-control-{j}","text":t,"expected":ds,"review":bucket=="review","bucket":bucket})
    return ret
