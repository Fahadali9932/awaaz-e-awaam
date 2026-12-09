"""Hand-authored natural full messages, with brackets only for fault annotations.
No test rows in training. No artificial abbreviation generation. Synthetic, not citizen records.
"""
TRAIN={
"kelectric":[
"Assalam o alaikum sir hum log bohot pareshan hain [hamare ghar me kal raat se light nhi arhi] bill time pe pay krte hain phir bhi ye haal hai kuch karen",
"yar ye kya mazak hai [subha se har adhe ghante bad light chali jati ha] kaam kese karen ghar me bachay bhi hain",
"sir meri request hai zara jaldi banda bhej den [hamari street me bijli ki tar toot ke neeche pari hui ha] bachay bahar khelte hain",
"bhai government wale sirf batein karte hain [hamare mohalle ka transformer jal gaya hai is waja se kal se bijli band hai] koi dekhne wala nahi",
"me yahan ka rehne wala hu [ghar me voltage itna kam arha hai ke fridge bhi nahi chal raha] please hamari complaint sun len",
"yaar hadd hogyi hai [puray block ki bijlee band hai] aaj mera exam hai aur mobile bhi charge nahi hai",
"sir pani ka koi masla nahi hai [hamare area me bijli ka aik phase nhi arha] pehle bhi complaint ki thi jawab nahi mila",
"hello sir [bijli ke khambay se chingariyan nikal rhi hain] ghar se nikalte hue dar lagta hai koi jaldi a jaye"
],
"kmc":[
"Assalam o alaikum sir me karachi ka rehne wala hu [hamari gali ki road pichlay 2 sal se tuti hui hai] roz bachon ko school le jate hain bohot mushkil hoti hai",
"yar in logon ko sharam nahi ati [main road pe bare bare gaddhay hain] meri bike bhi gir gai thi please isko banwa den",
"sir hamari request sun len [gali ki street light 1 haftay se kharab hai] rat ko ghar se nikalna mushkil hai",
"bhai kitni bar complaint karen [barish ka pani road pe khara hai aur barsati nala band hai] office jane me bohot pareshani hoti hai",
"hello sir [hamaray area me footpath bilkul toot gaya hai] meri ammi ko chalne me masla hota hai government se request hai",
"gas ka kaam to hogya lekin [jo road khodi thi wo abhi tak theek nahi ki gai] yaar sab ka roz ka rasta hai",
"bhai ghar ki light bilkul theek hai [road pe lagi sarkari light nahi jalti] rat ko andhera hota hai",
"sir hum tax dete hain [sarak ka aik hissa neeche baith gaya hai] ye log kab kaam karenge Allah jane"
],
"kwsc":[
"assalamualaikum sir [hamare ghar me 3 din se pani nahi arha] ghar me mehman bhi hain har roz tanker mangwana parta hai kuch karen",
"yar kya bakwas hai [nal se ganda pani arha hai jis me bohot smell hai] bachay bhi yehi pani peete hain jaldi theek karen",
"sir zara meri complaint likh len [hamari gali me pani ki main pipe phat gai hai] itna pani waste horha hai",
"bhai [gutter ka pani gali me nikal raha hai] ghar se bahar nahi nikal sakte koi sunne wala nahi hai",
"me roz subha office jata hu [nal ka pressure itna kam hai ke tanki nahi bharti] please koi solution den",
"sir light ka koi masla nahi [motor chal rhi hai lekin supply ka pani nhi arha] sab parosi bhi pareshan hain",
"yar Allah ka wasta hai [sewer line band hogyi hai aur ganda pani ghar me wapis arha hai] maa baap boorhay hain",
"hello [gali me gutter ka dhakan nahi hai] kal bachay ka paon phans gaya tha pls jaldi lagwa den"
],
"ssgc":[
"assalam o alaikum [hamare ghar me subha se gas nhi arhi] bachon ko nashta bhi nahi diya kya faida bill dene ka",
"yar ye har roz ka masla hai [gas ka pressure bohot kam hai chulha mushkil se jalta hai] thora to khayal karo",
"sir emergency hai [gas ke meter ke pas se gas leak horhi hai] please kisi ko foran bhejein",
"bhai main karachi me rehta hu [hamari street ki gas wali line se gas ki smell arhi hai] log dar rahe hain",
"hello sir [raat ko sui gas bilkul band hojati hai] ghar me khana pakana mushkil hai koi bataye kya karen",
"light aur pani to arha hai [gas subha se band hai] yar in department walon se kaho hamari bhi sun len",
"sir [gas ki pipe ka joint leak kar raha hai] hum ne valve band kardiya hai help chahiye",
"yar kitni martaba phone kar chuka hu [puray mohallay me gas ki supply nhi arhi 2 din se] aap log koi jawab hi nahi dete"
],
"sswmb":[
"assalamualaikum sir [hamare ghar k bahar kachra bohot jama hogya hai] bachay ghar me hain smell ki waja se betha nahi jata",
"yar koi kaam bhi kar liya karo [kachra uthany wali gari 1 haftay se nahi ayi] puri gali walay pareshan hain",
"bhai meri dukaan ke samne [public dustbin bhar gaya hai aur kachra bahar para hai] customer bhi nahi ate",
"sir [hamare mohalle me safai wala roz nahi ata aur kachra idhar udhar para hai] complaint karte karte thak gaye hain",
"Allah ka wasta hai [gali ke kone me mara hua kutta para hai koi uthany nahi arha] bohot badboo hai",
"road to theek hogai hai lekin [sarak ke kinare kachray ke dher abhi tak nahi uthaye] sir please kuch karen",
"hello sir [public kachra kundi se sara kachra gali me phail gaya hai] ghar jana mushkil hai",
"yar kya system hai [safai ki gari hamari street me ati hi nahi aur kachra jama rehta hai] roz ka rona hogya hai"
],
"sbca":[
"assalam o alaikum sir [hamare ghar ke sath bina permission building bana rahe hain] kisi se pocho to larte hain",
"yar koi check kare [samne wali building me extra manzil bina approval ke bana rahe hain] hamari family yahan rehti hai",
"sir bohot dar lagta hai [hamari building ka pillar toot raha hai aur bari crack par gai hai] inspection karwa den",
"bhai [barabar wale plot ki khudai se hamari building ki bunyad hil rahi hai] ghar walay bohot pareshan hain",
"hello sir [building ki chhat neeche ki taraf jhuk rhi hai] malik ko bola hai wo kuch nahi karta",
"me apni family ke sath yahan rehta hu [builder approved naqshay se zyada floor bana raha hai] koi rokne wala nahi hai",
"yar ye kya zulm hai [dukan banane ke liye building ki support wali deewar gira di hai] upar log rehte hain",
"sir road aur pani ka issue nahi [samne wali imarat ki deewar bahar ki taraf jhuk gai hai girne ka khatra hai] pls kisi ko bhejein"
]}
TEST={
"kelectric":[
"salam sir me student hu aur ghar se parhai krta hu [yahan kal sham se light nhi aarahi] mera paper bhi hai samajh nahi arha kis se baat karu",
"bhai boht hogya ab [hamari taraf bijlee har 10 minute me band horhi hai] aese kese kaam chalega",
"me ne pehle bhi msg kia tha koi jawab nahi aya [hamari gali ka transformer kharab hogya hai] puri gali wale wait kar rhe hain",
"yar bill to pura lete ho [ghar me current boht kam arha hai pankha bhi sahi nahi chal rha] ye kya tareeqa hai",
"sir main pani lene bahar gaya tha [electric pole ki wire neeche latak rhi thi abhi tak kisi ne nahi theek ki] wahan se bachay guzarte hain"
],
"kmc":[
"Sir mera ghar school ke pas hai [hamari gali ki road sari kharab hogai hai jagah jagah gaddhe hain] roz rickshaw wala bhi mana kardeta hai",
"bhai koi to sun lo [road ki street lights rat me bilkul nhi jal rhi] ghar late ata hu boht dar lagta hai",
"ye log sirf paise kha rhe hain [barish ka pani sarak se nikal nhi raha barsat wala nala band para hai] do din hogye",
"assalamualaikum [hamari main road ka footpath toot chuka hai] abu ko udhar se guzarna parta hai pls repair karwaen",
"gas ki supply to theek hogai shukriya [lekin jis jagah road khodi thi wahan abhi tak gehra gaddha hai] gaari gir sakti hai"
],
"kwsc":[
"Sir salam me apni family ke sath rehta hu [ghar me kal subha se paani ni arha] bahar se bottle leke guzaara kar rhe hain help kar den",
"yaar hadd hai [nal se brown rang ka pani aarha hai] kapre bhi kharab hogye is pani se",
"bhai meri dukan hai market me [gutter bhar gaya hai aur sewage ka pani road pe arha hai] business bhi nahi horha",
"me ne light check krli hai motor bhi chalti hai [magar water supply me pani hi nahi hai] pls koi check karen",
"sir [hamare ghar ke samne water supply ki pipe se pani nikal rha hai] 2 din se log bata rahe hain par koi aya nahi"
],
"ssgc":[
"salam bhai [hamare ghar me raat se gas nahi aarahi] bachon ka khana bahar se lana para government wale kya kar rahe hain",
"yar subha university jana hota hai [gas ka pressure itna low hota hai ke chai bhi mushkil se banti hai] har din yahi hal hai",
"sir jaldi help chahiye [gas ke meter wali pipe se leak ho rahi hai] ammi bhi ghar pe hain hum boht pareshan hain",
"hello me kal bhi complaint kar chuka hu [mohallay me sui gas ki supply band pari hai] aap log kab banda bhejenge",
"pani to agaya tha kal [ab gas ki main line se bohot smell arhi hai] please isko check krwa den"
],
"sswmb":[
"Sir assalam o alaikum [hamare ghar ke bahir kachre ka dher laga hai] hum kitni dafa bol chuke hain koi sunta hi nahi",
"bhai [kachray wali gadi 5 din se hamari gali me ni ayi] smell ki waja se darwaza kholna mushkil hai",
"yar ye kya gandagi hai [market ka dustbin overflow horha hai sara kachra road pe para hai] please uthwa den",
"salam [hamare area me safai karne wala nahi arha aur gali me kachra para hai] aap se request hai roz safai karwa den",
"pani ki pipe ka kaam hogaya lekin [jo kachra logon ne public collection point pe phenka hua hai wo nahi uth raha] mera ghar paas me hai"
],
"sbca":[
"bhai me karachi me rehta hu [mere ghar ke bilkul sath illegal construction horhi hai] malik kehta hai jahan jana hai chale jao",
"sir zara kisi ko bhejein [hamari building ke pillar me bohot bari darar agai hai] sab flat wale dar rhe hain",
"Assalam o alaikum [upar wale bina approval ek aur floor bana rhe hain] hum neeche rehte hain hamari koi nahi sunta",
"yar [barabar me basement khod rhe hain aur uski waja se hamari imarat ki foundation damage horhi hai] kis ko complaint karen",
"hello sir me ne road ki complaint nahi ki [samne wali building ka structural pillar jhuk rha hai] mere khayal se gir sakti hai jaldi check karen"
]}
def parse(data,split):
    result=[]
    for dept,ss in data.items():
        for j,s in enumerate(ss):
            assert s.count("[")==s.count("]")==1
            a,b=s.index("["),s.index("]")
            fault=s[a+1:b];text=s[:a]+fault+s[b+1:]
            result.append({"id":f"{split}-{dept}-{j}","text":text,"expected":[dept],"review":False,"bucket":"single","spans":[{"text":fault,"dept":dept,"state":"active","relation":"root"}],"fault_start":a,"fault_end":a+len(fault)})
    return result
