// AI-authored scenario seeds. Separate surface forms and scenario families by split.
// A synthetic pilot, not independent human gold.
export const banks={
 train:{
 kmc:['gali ki pakki road jagah jagah se baith gai hai','sarkari footpath ke slabs nikal gaye hain','mohallay ke public pul ki railing tut chuki hai','sarak par itne gehre khadde hain ke bike girti hai','gali ki street lights mahine se band pari hain','public road ka speed breaker bikhar gaya hai'],
 kwsc:['gutter ka ganda pani ulta gharon mein ghus raha hai','main supply se nalon mein pani bilkul nhi aa rha','peenay ke pani mein sewer ki gandagi mil rahi hai','sarkari water pipeline phat kar pani zaya kar rahi hai','sewer ka manhole bina dhakkan ke khula para hai','sewerage line choke hai aur badboo aa rahi hai'],
 kelectric:['poore block ki bijli har raat ghanton gayab rehti hai','bijli ka khamba tedha ho kar taaron ko kheench raha hai','transformer se chingariyan nikal rahi hain','voltage itna kam hai ke fridge bhi nhi chalta','electric meter se jalne ki boo aati hai','supply ka aik phase teen din se missing hai'],
 ssgc:['sui gas ke main pipe se gas leak ho rahi hai','ghar ke chulhon mein gas ka pressure na honay ke barabar hai','gas meter ke paas se hiss ki awaz aur boo aa rahi hai','hamari poori lane ki gas supply band pari hai','gas regulator leak kar raha hai','sarkari gas line khudai ke baad toot gai hai'],
 sswmb:['kachray ki gari do haftay se koora uthany nhi aayi','gali ke kone par murda janwar para sar raha hai','dustbin bhar gai hai aur plastic ka dher bahar hai','logon ka jama koora koi safai wala nahi utha raha','kachray ke dher ko roz aag lagai jati hai','waste collection walay hamari street chhor dete hain'],
 sbca:['bina approved naqshay ke building par do manzilein khari kar di hain','plaza ki chhat ka concrete tukron mein gir raha hai','seal shuda imarat mein phir se illegal tameer ho rahi hai','building ke column mein moti daraar par gai hai','building ke balcony ka hissa bahar ki taraf jhuk gaya hai','mana karne ke bawajood baghair permission basement khod rahe hain']
 },
 validation:{
 kmc:['public raste ka asphalt barish ke baad ukhar gaya','paidal chalne wali sarkari patri toot kar dhans gai','sarak ke beech bara surakh ho gaya hai','gali ka municipal lamp har sham bujha rehta hai'],
 kwsc:['water board ki supply se sirf hawa nikalti hai','sewer pipe jam hai aur bathroom mein sewage backflow hai','municipal nal ka pani mitti wala nikal raha hai','public manhole ki chhat toot kar neeche gir gai hai'],
 kelectric:['feeder bar bar trip hone se ilaqay mein light band hai','electric line ka nanga wire raste mein latak raha hai','power pole ki bunyad se khamba girne wala hai','ghar ka electricity connection voltage fluctuate kar raha hai'],
 ssgc:['sui gas ki underground line se risao ki boo phail rahi hai','gas ka supply valve kharab hone se chulha nahi jal raha','gas ka meter phatne jaisi awaz kar raha hai','subah se kisi ghar mein natural gas ki supply nahi'],
 sswmb:['municipal waste pickup na hone se bags sarak pe sar rahe hain','safai team ne colony ka garbage point khali nahi kiya','kundi ka koora bachon ke rastay tak bikhar gaya','kachra uthane wala truck roz dusri lane se wapas chala jata hai'],
 sbca:['sanction ke baghair commercial floor add kiya ja raha hai','construction site ki deewar bagal ke ghar par jhuk rahi hai','purani building ke load bearing beam mein crack hai','stop work notice ke bawajood concrete dala ja raha hai']
 },
 regression:{
 kmc:['hamari public lane ka farsh itna uncha neecha ho gaya ke chalna dushwar hai','sarkari sarak ki bajri nikal kar bare garhe ban gaye','main road ka paidal crossing ka concrete toot gaya','public street ka lamp post laga hai magar roshni nahi deta'],
 kwsc:['paani ka public distribution pipe underground se leak ho raha hai','gatar ubal ke sehan tak sewage pohncha raha hai','tap mein supply ke waqt bhi aik qatra pani nahi aata','municipal drinking water mein kaali gandagi aa rahi hai'],
 kelectric:['electricity ke pole par laga transformer dhuwan de raha hai','ghar ghar mein batti palak jhapakti aur band hoti rehti hai','live electrical cable ka tukra zameen tak aa gaya hai','area ki power supply raat se bahal nahi hui'],
 ssgc:['natural gas ki supply itni kam hai ke khana kachcha reh jata hai','sui gas connection ke joint se tez gas ki smell aa rahi hai','gas pipeline ka zameen se nikla hissa damage hai','gas meter ka regulator pressure rok raha hai'],
 sswmb:['colony ki garbage trolley ulat kar waste raste mein chhor gai','galiyon ki safai ka staff hafton se hazir nahi','municipal koora center se refuse overflow kar raha hai','kachray ke plastic bags uthne ke bajaye roz barhte ja rahe hain'],
 sbca:['building ki chhat par gair qanooni extra portion ban raha hai','residential imarat ki bunyadi deewar alag ho rahi hai','plaza ke structural pillars ka sariya bahar nazar aa raha hai','approved plan se bahar building extend kar rahe hain']
 }
};
export const voices={
 train:[
 ['assalam o alaikum mein yahan ka purana rehne wala hun aur aaj majboor ho kar likh raha hun','bhai pehle bhi itni baar bataya tha kisi ne jawab tak nahi diya. government ko awam ki parwah hai ya nahi','hum bhi insan hain yaar. khuda ke liye sharam karo aur masla dekhne ke liye team bhejo.'],
 ['meri arz sun lein main ghar walon ki taraf se yeh darkhwast bhej raha hun','do hafte ho gaye main roz daftar ka chakkar nahi laga sakta, tax dene ke bawajood koi sunwai nhi','kya faida in wadon ka. please is baar sirf message ka jawab nahi asal kaam bhi karwa dein.'],
 ['yar aik baat batao hum kis se shikayat karein main roz subah kaam par nikalta hun','har taraf log pareshan hain aur afsar sahab bas kal ka keh ke chale jate hain. koi sharam hai','mujhe siyasi behas nahi chahiye bas jo kaam pending hai us par foran action lo.'],
 ['salam sir main apni taraf se poore mohallay ki request kar raha hun','itna mushkil waqt hai bachon aur buzurgon ka bhi khayal kar lo. government so rahi hai kya','hamara maqsad kisi ko zaleel karna nahi lekin tang aa gaye hain. report ko nazar andaz mat karna.']
 ],
 validation:[
 ['main aik kirayedar hun aur sab ki taraf se likhne ki ijazat le kar betha hun','pichli martaba kaha tha form bhar do phir call karo magar kisi ka reply nahi aya. government kuch to kare','main lecture nahi dena chahta bas haqeeqi masla solve karwana hai. jawab dekar bhool mat jana.'],
 ['hello jee aaj duty se aate hi yeh message kar raha hun','sahab aap logon ko andaza bhi hai awam kis mushkil se guzar rahi hai. sharam karni chahiye','meri baat puri parh lo aur munasib team ko bhej dena. faltu ke chakkar ab nahi kaat sakta.']
 ],
 regression:[
 ['assalam alaikum dosto main aik aam shehri hun aur meri yeh pehli online complaint hai','bohat sabr kar liya ab hadd ho gai. kisi government office mein seedhi baat samajh kyun nahi aati','ghar ke log bhi mujh se roz poochte hain kuch hua ya nahi. baraye meherbani jaldi se kaam kara do.'],
 ['dekho ji koi mera message parh bhi raha hai main apne ilaqay ka haal batane laga hun','bakwas tasalliyan dete rehte ho tum log. poori colony is baat se tang hai aur ab koi aur bahana nahi chalega','mera koi personal faida nahi hai main sirf chahta hun ke aam logon ko sukoon mile. actual report aagay bhejna.']
 ]
};
export const nonfaults={
 train:{kmc:'sarak pehle hi theek kar di gai thi',kwsc:'pani ki supply ab theek chal rahi hai',kelectric:'bijli ka masla kal hal ho gaya',ssgc:'gas ki koi complaint nahi hai',sswmb:'kachra kal uthaya ja chuka hai',sbca:'building ke naqshay mein koi khilaf warzi nahi'},
 validation:{kmc:'road ki marammat mukammal ho gai hai',kwsc:'water line ka purana leak durust ho chuka hai',kelectric:'electricity ki supply bilkul theek hai',ssgc:'gas ka purana risao repair ho gaya',sswmb:'garbage pickup ke hawalay se koi shikayat nahi',sbca:'imarat ki tameer approved hai'},
 regression:{kmc:'public raste ka purana garha bhar diya gaya hai',kwsc:'nalon ka pani band nahi hai',kelectric:'light ab musalsal aa rahi hai',ssgc:'gas ki smell wala masla pehle hi durust ho gaya',sswmb:'koora uthaya ja chuka hai',sbca:'building mein koi gair qanooni izafa nahi hua'}
};
