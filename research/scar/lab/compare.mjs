// research/scar/comparison/archive/current-engine.ts
var DOMAIN_EVIDENCE = {
  kmc: {
    assets: [
      /\bsarak\b/i,
      /\bsadak\b/i,
      /\broad\b/i,
      /\bfootpath\b/i,
      /\bfoot\s*path\b/i,
      /\bstreet\s*lights?\b/i,
      /\bbatti\b/i,
      /\bbattiyan\b/i,
      /\bchauraha\b/i,
      /\bchowk\b/i,
      /\bbridge\b/i,
      /\bpul\b/i,
      /\bunderpass\b/i,
      /\btiles\b/i,
      /\basphalt\b/i,
      /\bpavement\b/i,
      /\bnaali\b/i,
      /\bnaala\b/i,
      /\bnullah\b/i,
      /\bstormwater(?:\s*drain)?\b/i,
      /\bdrainage\s*nala\b/i,
      /\bdrainage\b/i,
      /\bbarish\s*ka\s*paani\b/i,
      /\bflyover\b/i,
      /\bdivider\b/i,
      /\bpedestrian\s*bridge\b/i,
      /\bfootbridge\b/i,
      /\bbarsati\s*nala\b/i,
      /\bbarasati\s*nala\b/i
    ],
    defects: [
      /\btoot\b/i,
      /\btooti\b/i,
      /\btoota\b/i,
      /\bgaddha\b/i,
      /\bgaddhay\b/i,
      /\bgaddhe\b/i,
      /\bgaddhon\b/i,
      /\bkhadda\b/i,
      /\bkhadday\b/i,
      /\bkhaddhon\b/i,
      /\bpothole\b/i,
      /\bpotholes\b/i,
      /\bdhans\b/i,
      /\bkharab\b/i,
      /\bdamage\b/i,
      /\bdamaged\b/i,
      /\brepair\b/i,
      /\brebuild\b/i,
      /\bbana(?:o|ein)\b/i,
      /\bandhera\b/i,
      /\bencroachment\b/i,
      /\bqabza\b/i,
      /\bpatharay\b/i,
      /\bgaariyan\s*lagti\b/i,
      /\bgehra\b/i,
      /\bdarya\b/i,
      /\bubal\s*kar\s*road\b/i,
      /\bandhera\s*rehta\b/i,
      /\bbattiyan\s*kharab\b/i,
      /\bband\s*pari\b/i,
      /\bband\s*hain\b/i,
      /\bpaani\s*khara\b/i,
      /\bdo\s*foot\s*paani\b/i,
      /\bdrainage\s*nala\s*kaam\s*nahi\s*kar\s*raha\b/i,
      /\bkaam\s*nahi\s*kar\s*raha\b/i,
      /\bdhakkan\s*(?:gayab|chori|missing)?\b/i,
      /\bexpansion\s*joint\b/i,
      /\bspeed\s*breaker\b/i,
      /\bdivider\b/i,
      /\bblock\s*para\b/i,
      /\bbarsati\s*nala\b/i,
      /\bnala\s*(?:choke|kachray)\b/i,
      /\bsariya\s*nikal\b/i,
      /\bbarish\b[^.!?;]{0,100}\bpani\s*khara\b/i
    ],
    denials: [
      /\bsarak\s+(?:bilkul\s+)?theek\b/i,
      /\broad\s+(?:toot|tooti)\s+(?:hui\s+)?na?h?i\b/i,
      /\bsarak\s+(?:toot|tooti)\s+(?:hui\s+)?na?h?i\b/i,
      /\bfootpath\s+kharab\s+(?:hua\s+)?na?h?i\b/i,
      /\b(?:road|sadak|sarak|street|gali|pothole|street\s*lights?)\s*(?:ka|ki|ke|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i,
      /\broad\s*(?:theek|sahi)\s*hai\b/i,
      /\b(?:sarak|road)\s+(?:ka\s+masla\s+)?(?:theek|hal|solve)\s+ho\s+gay[ai]\b/i,
      /\broad\s+repair\s+ho\s+chuki\s+hai\b/i
    ]
  },
  kwsc: {
    assets: [
      /\bpani\b/i,
      /\bpaani\b/i,
      /\bwater\b/i,
      /\bsewer\b/i,
      /\bsewerage\b/i,
      /\bgutter\b/i,
      /\bmanhole\b/i,
      /\bwater\s*main\b/i,
      /\bwater\s*(?:pipe|pipeline|supply)\b/i,
      /\bsarkari\s*pani\b/i,
      /\bpublic\s*(?:water|pani|pipe|pipeline)\b/i,
      /\bpipe\b/i,
      /\bpipeline\b/i,
      /\bwater\s*board\b/i,
      /\bkwsc\b/i,
      /\bkw&sc\b/i,
      /\bdrinking\s*water\b/i,
      /\btap\b/i,
      /\bsewage\b/i,
      /\btanki\b/i,
      /\btankee\b/i,
      /\bsewer\s*line\b/i,
      /\bwater\s*supply\s*line\b/i,
      /\bwater\s*pipeline\b/i,
      /\bdrinking\s*water\s*line\b/i,
      /\bseptic\s*tank\b/i
    ],
    defects: [
      /\bleak\b/i,
      /\bleakage\b/i,
      /\bphat\b/i,
      /\bphati\b/i,
      /\bphatne\b/i,
      /\bburst\b/i,
      /\boverflow\b/i,
      /\bubalta\b/i,
      /\bubal\b/i,
      /\btalaab\b/i,
      /\bcover\s*missing\b/i,
      /\blid\b/i,
      /\bsookhi\b/i,
      /\bpressure\s*(?:intihai|bohot|bht|nihayat|bohat)?\s*kam\b/i,
      /\bpressure\s*(?:na\s*hone|zero)\b/i,
      /\bpani\s*(?:bilkul\s*|bhi\s*)?na?h?i\b/i,
      /\bpani\s*nahi\s*aa\s*raha\b/i,
      /\bwater\s*nahi\s*aa\s*raha\b/i,
      /\bsupply\s*(?:mukammal|bilkul|poori)?\s*band\b/i,
      /\bshortage\b/i,
      /\bchori\b/i,
      /\bband\s*hai\b/i,
      /\breplace\s*lid\b/i,
      /\bcovers?\s*missing\b/i,
      /\bcontaminated\b/i,
      /\btoxic\s*smell\b/i,
      /\btanki\s*nahi\s*bhar\b/i,
      /\bsewer\s*line\s*choke\b/i,
      /\bchoke\b/i,
      /\bsirf\s*hawa\s*aa\s*rahi\b/i,
      /\bganda\s*pani\b/i,
      /\bsewage\s*mix\b/i,
      /\bgutter\s+(?:ka\s+)?(?:ganda\s+)?pani\s+beh\s+raha\b/i,
      /\bdhakkan\s*(?:gayab|chori|missing)?\b/i,
      /\bmanhole\s*ka\s*dhakkan\b/i,
      /\bganda\s*(?:black\s*|kala\s*)?pa?ni\b/i,
      /\b(?:sewer|sewage)\s*(?:ka\s*.*?)?mix\b/i,
      /\bmix\s*(?:ho\s*kar\s*)?aa\s*raha\b/i,
      /\bbadboo(?:dar)?\s*pa?ni\b/i,
      /\bbadboo\s*phail\b/i,
      /\bsewerage\s*line\s*collapse\b/i,
      /\bline\s*collapse\b/i,
      /\bback\s*maar\b/i,
      /\bback\s*flow\b/i
    ],
    denials: [
      /\bye\s+pani\s+ka\s+masla\s+na?h?i\b/i,
      /\bpani\s+ka\s+koi\s+masla\s+nahi\b/i,
      /\bwater\s+ka\s+masla\s+nahi\b/i,
      /\bpani\s+ka\s+masla\s+(?:solve|hal|theek)\s*ho\s*gaya\b/i,
      /\b(?:pani|water|sewer|sewage|gut?tar)\s*(?:ka|ki|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i,
      /\bpehle\s*(?:pani|water)\s*(?:ka\s+)?(?:masla|issue)\s*tha\s*lekin\s*ab\s*(?:theek|hal)\b/i,
      /\bpani\s*(?:ka\s*)?(?:koi\s*)?issue\s*nahi\b/i,
      /\bpani\s*theek\s*hai\b/i,
      /\bpani\s*(?:theek|saaf|sahi)\s*hai\b/i
    ]
  },
  kelectric: {
    assets: [
      /\bbijli\b/i,
      /\blight\b/i,
      /\bcurrent\b/i,
      /\bfeeder\b/i,
      /\btransformer\b/i,
      /\btaar\b/i,
      /\bwire\b/i,
      /\bpole\b/i,
      /\bkhamba\b/i,
      /\bvoltage\b/i,
      /\bpower\b/i,
      /\bk-?electric\b/i,
      /\b11kv\b/i,
      /\bjumper\b/i,
      /\bcutout\b/i,
      /\bfuse\b/i,
      /\belectricity\s*pole\b/i,
      /\bphase\b/i,
      /\bphases\b/i,
      /\bload\s*shedding\b/i
    ],
    defects: [
      /\bload\s*shedding\b/i,
      /\bspark\b/i,
      /\bsparking\b/i,
      /\bblast\b/i,
      /\bshort\s*circuit\b/i,
      /\btrip\b/i,
      /\blatak\b/i,
      /\bhanging\b/i,
      /\bjhatkay\b/i,
      /\bbijli\s*nahi\s*aa\s*rahi\b/i,
      /\blight\s*nahi\s*aa\s*rahi\b/i,
      /\bbijli\s*nahi\b/i,
      /\blight\s*nahi\b/i,
      /\bcurrent\s*nahi\s*(?:aa\s*raha|hai)?\b/i,
      /\blight\s*gayi\b/i,
      /\blight\s*chali\s*gayi\b/i,
      /\bbijli\s*chali\s*gayi\b/i,
      /\bbijli\s*gayi\b/i,
      /\blight\s*band\b/i,
      /\bbijli\s*band\b/i,
      /\bbijli\s*gayab\b/i,
      /\blight\s*gayab\b/i,
      /\bfeeder\s*band\b/i,
      /\bfeeder\s*fault\b/i,
      /\bfeeder\s*down\b/i,
      /\bbar\s*bar\s*(?:light|bijli)?\s*ja\s*ra?h?i\b/i,
      /\btransformer\s*(?:ka\s*)?(?:blast|jal\s*gaya|phat\s*gaya|kharab|fault)\b/i,
      /\bfeeder\s*(?:ka\s*)?(?:fault|band)\b/i,
      /\bpower\s*outage\b/i,
      /\bpower\s*cut\b/i,
      /\bband\s*hai\b/i,
      /\bpower\s*supply\s*cut\s*off\b/i,
      /\bzero\s*voltage\b/i,
      /\blow\s*voltage\b/i,
      /\bsingle\s*phase\b/i,
      /\bburnt\b/i,
      /\bsnapping\b/i,
      /\bphase\s+\d+\s+(?:gayab|band|missing|down|trip|fault)\b/i,
      /\bcorroded\b/i,
      /\bmight\s*collapse\b/i,
      /\b(?:2|do)?\s*phase\s*gayab\b/i,
      /\bdim\s*light\b/i,
      /\bvoltage\s*(?:drop|fluctuation|low|kam|up\s*down|bohat\s*zyada\s*low|nahi\s*aa\s*raha|nahi\s*hai|ka\s*masla)\b/i,
      /\bfeeder\s*trip\b/i,
      /\btoot\s*(?:kar\s*)?(?:zameen\s*par\s*)?(?:gir|giri)\b/i,
      /\b(?:taar|wire|pole|khamb[ae])\s*(?:bhi\s*)?toot(?:i|a|ay|e)?\b/i,
      /\b(?:pole|khamb[ae]|transformer|taar|wire)\s+(?:gir|tedha|jhuk|tilted|girne)\b/i,
      /\bgir\s*raha\b/i,
      /\bnangi\s*taar\b/i,
      /\bappliances\s*jalne\b/i,
      /\bbijli\s*ki\s*wajah\s*se\b/i,
      /\blight\s*ki\s*wajah\s*se\b/i
    ],
    denials: [
      /\bpole\s+kharab\s+nahi\b/i,
      /\bbijli\s+ka\s+masla\s+nahi\b/i,
      /\blight\s+theek\s+hai\b/i,
      /\bbijli\s+ka\s+masla\s+(?:solve|hal|theek)\s*ho\s*gaya\b/i,
      /\b(?:bijli|light|current|electricity|voltage|load\s*shedding|transformer|wire|taar)\s*(?:ka|ki|ke|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i,
      /\bbijli\s*(?:theek|aa\s*rahi)\s*hai\b/i
    ]
  },
  ssgc: {
    assets: [
      /\bgas\b/i,
      /\bsui\s*gas\b/i,
      /\bgas\s*pipe\b/i,
      /\bgas\s*pipeline\b/i,
      /\bgas\s*line\b/i,
      /\bgas\s*mains\b/i,
      /\bgas\s*meter\b/i,
      /\bchulha\b/i,
      /\bflame\b/i,
      /\bssgc\b/i,
      /\bregulator\b/i,
      /\bdiaphragm\b/i,
      /\bnatural\s*gas\b/i
    ],
    defects: [
      /\bboo\b/i,
      /\bsmell\b/i,
      /\bhiss\b/i,
      /\bleak\b/i,
      /\bleakage\b/i,
      /\bphat\b/i,
      /\bphati\b/i,
      /\bphatne\b/i,
      /\bgas\s*(?:bilkul\s*|bhi\s*)?na?h?i\b/i,
      /\bgas\s*band\b/i,
      /\bgas\s*gayab\b/i,
      /\bpressure\b/i,
      /\bchulha\s*nahi\s*jal\b/i,
      /\bflame\s*nahi\b/i,
      /\baag\s*lagne\b/i,
      /\bdhamaka\b/i,
      /\bburst\b/i,
      /\bkam\s*aa\s*raha\b/i,
      /\bruptured\b/i,
      /\bwhistling\b/i,
      /\bblowing\s*out\b/i,
      /\bchulha\s*band\b/i,
      /\bnahi\s*aa\s*rahi\b/i,
      /\bsupply\s*(?:mukammal|bilkul|poori)?\s*band\b/i,
      /\bgas\s*(?:na\s*hone|gayab)\b/i,
      /\bkhana\s*banana\s*namumkin\b/i,
      /\btez\s*boo\b/i,
      /\bcylinder\s*lana\s*parh\b/i,
      /\bescape\b/i,
      /\bgas\s*escape\b/i,
      /\bmachis\b/i,
      /\bflame\s+(?:bilkul\s+)?(?:peel[ae]y?|yellow|low|kam|weak)\b/i
    ],
    denials: [
      /\bgas\s+ka\s+koi\s+issue\s+nahi\b/i,
      /\bye\s+gas\s+ka\s+masla\s+na?h?i\b/i,
      /\bgas\s+leak\s+nahi\s+hai\b/i,
      /\bgas\s+theek\s+hai\b/i,
      /\bgas\s+(?:theek\s+ho\s+gayi|ka\s+masla\s+(?:solve|hal|theek)\s*ho\s*gaya)\b/i,
      /\b(?:gas|suigas|cylinder|pipeline)\s*(?:ka|ki|ke|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i,
      /\bgas\s*(?:theek|aa\s*rahi)\s*hai\b/i,
      /\bgas\s+(?:ki\s+)?supply\s+(?:bilkul\s+)?(?:theek|sahi)\s+hai\b/i
    ]
  },
  sswmb: {
    assets: [
      /\bkachra\b/i,
      /\bkachray\b/i,
      /\bkura\b/i,
      /\btrash\b/i,
      /\bgarbage\b/i,
      /\bdustbin\b/i,
      /\bdustbins\b/i,
      /\bbin\b/i,
      /\bbins\b/i,
      /\bdhabay\b/i,
      /\bdead\s*animal\b/i,
      /\bkachra\s*kundi\b/i,
      /\bsswmb\b/i,
      /\bwaste\b/i,
      /\bdumpster\b/i,
      /\bmurda\s*janwar\b/i,
      /\blaash\b/i,
      /\bcarcass\b/i,
      /\billegal\s*(?:garbage\s*)?dump\b/i,
      /\bdump\b/i,
      /\bgarbage\s*dump\b/i,
      /\bdumping\s*site\b/i
    ],
    defects: [
      /\bnahi\s*uth(?:a|aya|ti|te)?\b/i,
      /\bnahi\s*uthta\b/i,
      /\buthta\s*nahi\b/i,
      /\buthaya\s*nahi\b/i,
      /\bpara\s*hai\b/i,
      /\bpara\s*hua\b/i,
      /\bpari\s*hai\b/i,
      /\bparay\s*hain\b/i,
      /\bpare\s*hain\b/i,
      /\bparha\s*hai\b/i,
      /\bparhi\s*hai\b/i,
      /\bdher\b/i,
      /\boverflow\b/i,
      /\bbikhra\b/i,
      /\bgir\s*raha\b/i,
      /\bbadbu\b/i,
      /\bbadboo\b/i,
      /\bbad-?boo\b/i,
      /\bmachar\b/i,
      /\bstolen\b/i,
      /\bmissing\b/i,
      /\bdisinfect\b/i,
      /\baccumulation\b/i,
      /\bjama\b/i,
      /\brefusing\s*to\s*enter\b/i,
      /\bclogging\b/i,
      /\brotting\s*odor\b/i,
      /\bclean\s*bin\b/i,
      /\bgari\s*nahi\s*aa?i\b/i,
      /\bgaari\s*nahi\s*aa?i\b/i,
      /\bdump\s*ban\s*chuka\b/i,
      /\bkutte\s*nooch\b/i,
      /\bsaans\s*lena\s*mushkil\b/i,
      /\baag\s*laga\b/i,
      /\bdhuwan\b/i,
      /\btaffun\b/i,
      /\bsafai\s*(?:bilkul\s*|bhi\s*)?na?h?i\b/i,
      /\billegal\s+(?:(?:garbage|waste|trash)\s+)?dump(?:ing)?\b/i,
      /\b(?:garbage|waste|trash)\s+dump(?:ing)?\s+(?:is\s+)?illegal\b/i
    ],
    denials: [
      /\bkachra\s+(?:bilkul\s+)?theek\s+se\s+uth\s+gaya\b/i,
      /\bkachray\s+ka\s+masla\s+nahi\b/i,
      /\b(?:kachra|garbage|safai|waste|trash|kunda)\s*(?:ka|ki|ke|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i,
      /\bsafai\s*(?:theek|ho\s*chuki)\s*hai\b/i
    ]
  },
  sbca: {
    assets: [
      /\bbuilding\b/i,
      /\bimarat\b/i,
      /\bfloor\b/i,
      /\bfloors\b/i,
      /\bchajja\b/i,
      /\bbalcony\b/i,
      /\bpillar\b/i,
      /\bpillars\b/i,
      /\bwall\b/i,
      /\bdeewar\b/i,
      /\bfoundation\b/i,
      /\bfoundations\b/i,
      /\bbasement\b/i,
      /\bexcavation\b/i,
      /\bplot\b/i,
      /\bdukan\b/i,
      /\bcommercial\b/i,
      /\bcos\b/i,
      /\bcompulsory\s*open\s*space\b/i,
      /\bsbca\b/i,
      /\bconstruction\b/i,
      /\bpremises\b/i,
      /\bbungalow\b/i,
      /\bopen\s*space\b/i,
      /\bcos\s*par\b/i,
      /\bunsafe\s*building\b/i,
      /\b(?:chhat|chhajja|godam|warehouse|shops?|rooms?|lanter|plazas?|manzil)\b/i
    ],
    defects: [
      /\billegal\b/i,
      /\bgheir\s*qanooni\b/i,
      /\bbina\s*permit\b/i,
      /\bbina\s*noc\b/i,
      /\bextra\s*floor\b/i,
      /\bcrack\b/i,
      /\bcracks\b/i,
      /\bdarar\b/i,
      /\bdaraar\b/i,
      /\bcollapse\b/i,
      /\bgirne\s*ka\s*khatra\b/i,
      /\bbowing\b/i,
      /\bdilapidated\b/i,
      /\bwithout\s*shoring\b/i,
      /\bseal\s*shuda\b/i,
      /\bcode\s*violation\b/i,
      /\bviolation\b/i,
      /\bevacuation\b/i,
      /\baccess\s*block\b/i,
      /\bstop-work\b/i,
      /\bseal\s*the\s*premises\b/i,
      /\bschool\b/i,
      /\bhospital\b/i,
      /\bkhasta\s*haal\b/i,
      /\bgirne\s*wali\b/i,
      /\bsealing\s*order\b/i,
      /\bdobara\s*illegal\s*kaam\b/i,
      /\bdemolition\s*vibration\b/i,
      /\bkhatarnak\s*dara?ar\b/i,
      /\bunsafe\b/i,
      /\bghair\s*qanooni\b/i,
      /\bbaghair\s+shoring\b/i,
      /\bset[- ]back\s+(?:rules\s+)?violat\w*\b/i
    ],
    denials: [
      /\bbuilding\s+theek\s+hai\b/i,
      /\billegal\s+kaam\s+nahi\b/i,
      /\b(?:illegal\s*construction|builder|manzila|dhamaka|demolition)\s*(?:ka|ki|ke|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i
    ]
  }
};
var RECIPIENT_PATTERNS = [
  [/\bk-?electric\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "kelectric"],
  [/\bkmc\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "kmc"],
  [/\b(?:kw&?sc|water\s*board)\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "kwsc"],
  [/\bssgc\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "ssgc"],
  [/\bsswmb\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "sswmb"],
  [/\bsbca\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "sbca"],
  [/\bletter\s+likha\s+tha\b/i, "any"]
];
var CONSEQUENCE_INDICATORS = [
  /\bjis\s*(?:ki\s*)?wajah\s*se\b/i,
  /\bus\s*(?:ki\s*)?wajah\s*se\b/i,
  /\bis\s*liye\b/i,
  /\bis\s*wajah\s*se\b/i,
  /\bhone\s*se\b/i,
  /\bpedestrian\s*access\s*block\b/i
];
var VAGUE_PATTERNS = [
  /\bajeeb\s*masla\s*hai\b/i,
  /\bkoi\s*dekh\s*le\b/i,
  /\byahan\s*koi\s*masla\s*hai\b/i,
  /\bbohot\s*masla\s*hai\b/i,
  /\bhalaat\s*bohot\s*kharab\b/i
];
var OUT_OF_SCOPE_PATTERNS = [
  /\bpadosi\s*ghar\s*ke\s*andar\b/i,
  /\bghar\s*ke\s*andar\s*mujhe\s*pareshan\b/i,
  /\bfamily\s*dispute\b/i,
  /\bshauhar\s*biwi\b/i,
  /\b(?:makan\s*malik|kiraya|rent\s*barha|ghar\s*khali|tenant|landlord|bina\s*notice\s*rent)\b/i,
  /\b(?:cyber\s*crime|fraud\s*caller|atm\s*se\s*paise|paise\s*deduct|bank\s*account)\b/i,
  /\b(?:traffic\s*police|challan\s*kaat|mobile\s*cheen|snatching|dacoity|wardatein)\b/i,
  /\b(?:mobile|phone|wallet|bike|motorcycle|gaari|car|paise|paisa)\s+(?:ki\s+|ka\s+)?chori\b/i,
  /\b(?:school\s*management|fees\s*barha|private\s*school\s*fees)\b/i,
  /\b(?:padosi\s*ke\s*kuttay|kutte\s*ne\s*kaat)\b/i
];
function hasIndependentWaterFault(text) {
  return /\b(sewer|gutter|sookhi|supply\s*band)\b/i.test(text) || /\b(?:pipe|pipeline|water\s*main|water\s*line|pani\s*ki\s*line)\b/i.test(text) && /\b(?:leak|leakage|phat|phati|burst|choke|contaminated)\b/i.test(text);
}
var LOCATION_INDICATORS = [
  /\b(gali\s*(?:number|no)?\s*\d+|block\s*\d+|sector\s*\d+|phase\s*\d+|street\s*\d+)\b/i,
  /\b(clifton|saddar|nazimabad|korangi|baldia|jauhar|gulshan|north\s*karachi|site|lyari|malir|fb\s*area|liaquatabad)\b/i,
  /\b(chowrangi|chowk|road\s*number|market|bridge|mor|stop|plaza)\b/i
];
var HISTORICAL_RESOLVED_PATTERNS = [
  /\b(?:theek|hal|solve)\s*(?:ho\s*gay[ai]|ho\s*chuki|ho\s*chuka)\b/i,
  /\bpehle\s+.*?\s+(?:tha|thi)\s+lekin\s+ab\s+theek\b/i,
  /\bpehle\b[^.?!;]{0,50}\b(?:tha|thi)\b/i,
  /\bpehle\s+toot\w*\s+(?:hui\s+)?thi\b/i,
  /\brepair\s+ho\s+chuki\b/i,
  /\bsafai\s+ho\s+chuki\b/i,
  /\buth\s+gaya\b/i,
  /\bmasla\s+theek\s+ho\s+gaya\b/i
];
function normalizeRomanUrduText(text) {
  let t = (text || "").toLowerCase();
  t = t.replace(/\b(bijli|bijlee|bjl|gas|gass|pani|paani|pni)(nahi|nhi|nai)(a{1,2}(?:rahi|rhi|raha|rha))\b/g, "$1 nahi $3");
  t = t.replace(/\b(pani|paani|pni|bijli|gas)(aaraha|aarahi|aarha|aarhi)\b/g, "$1 $2");
  t = t.replace(/\b(road|sarak|sadak|gutter|pipeline|transformer|building|imarat)(kharab|khrab|toot|choke|leak)\b/g, "$1 $2");
  t = t.replace(/\bdistributionline\b/g, "distribution line");
  t = t.replace(/\b(bijli|gas|pani|paani|kachra)(nahi|nhi|nai)(?:\b)/g, "$1 nahi");
  t = t.replace(/\bgas{3,}\b/g, "gas").replace(/\bpa{2,}ni{2,}\b/g, "pani").replace(/\bbi{2,}jli{1,}\b/g, "bijli").replace(/\bkachra{3,}\b/g, "kachra");
  t = t.replace(/\b(se|ke|ki|ka|aur|yahan|mein|bhi)(gas|gass|pani|paani|bijli|road|sarak|gutter|kachra|transformer|basement|building|imarat|supply|barsati|waste|pipe|pipeline|line|dhakkan|khamba|pole|chulha)\b/g, "$1 $2");
  t = t.replace(/\b(gas|gass|pani|paani|bijli|road|sarak|gutter|kachra|transformer|basement|building|imarat|supply|flame|pipe|pipeline|line|wire|taar|pole|chulha)(par|ke|ki|ka|mein|band|gayab|leak|leek|burst|phat|phati|toot|tooti|choke|kharab)\b/g, "$1 $2");
  t = t.replace(/\b(aur|sath)(sath|hi)\b/g, "$1 $2");
  t = t.replace(/\b(aik)(sath)\b/g, "$1 $2");
  t = t.replace(/\b(do|teen|chaar)(baray|alag|maslon|maslay)\b/g, "$1 $2");
  t = t.replace(/\b(hai|hain|tha|thi)(aur|lekin|magar)\b/g, "$1 $2");
  t = t.replace(/\b(ho|nahi)(rahi|raha|rahe|chal|jal)\b/g, "$1 $2");
  t = t.replace(/\b(theek|kharab|gayab|missing|gaya|gayi|gaddha|khadda|toot|toota|tooti|choke|burst|leak)(hai|hain|tha|thi)\b/g, "$1 $2");
  t = t.replace(/\bgass\b/g, "gas");
  t = t.replace(/\b(?:transfamer|trnsfrmr)\b/g, "transformer");
  t = t.replace(/\bsadak\b/g, "sarak");
  t = t.replace(/\bubhal\b/g, "ubal");
  t = t.replace(/\bubhalta\b/g, "ubalta");
  t = t.replace(/\b(nhi|nai|naheen|nhn)\b/g, "nahi");
  t = t.replace(/\b(aarhi|arhi|aarahi|arahi)\b/g, "aa rahi");
  t = t.replace(/\b(aarha|arha|aaraha|araha)\b/g, "aa raha");
  t = t.replace(/\b(waja|vajha|vaja)\b/g, "wajah");
  t = t.replace(/\b(boht|bht|bohat|bhat)\b/g, "bohot");
  t = t.replace(/\b(choolha|chula|chulh+a)\b/g, "chulha");
  t = t.replace(/\b(gadda|gadha)\b/g, "gaddha");
  t = t.replace(/\b(khrab|xrab|khara+b)\b/g, "kharab");
  t = t.replace(/\b(too+t|tooti|toota)\b/g, "toot");
  t = t.replace(/\b(phat+a|phati|phtti)\b/g, "phat");
  t = t.replace(/\b(leee+k|leek)\b/g, "leak");
  t = t.replace(/\b(dhamak+a|dhmaka)\b/g, "dhamaka");
  t = t.replace(/\b(dara+r|dararein|draren)\b/g, "daraar");
  t = t.replace(/\b(dumper|damper)\b/g, "dumper");
  t = t.replace(/\b(sweeper|swpr)\b/g, "sweeper");
  t = t.replace(/\b(voltage|voltg)\b/g, "voltage");
  t = t.replace(/\b(hy|\bh\b)\b/g, "hai");
  t = t.replace(/\b(rhi|rhin)\b/g, "rahi");
  t = t.replace(/\b(rha|rhe|rhay)\b/g, "rahe");
  t = t.replace(/\b(zada|zyadh)\b/g, "zyada");
  t = t.replace(/\b(hoi\s*v|hoi\s*hai|ho\s*gae|ho\s*gai)\b/g, "hui hai");
  t = t.replace(/\b(gy|gai)\b/g, "gayi");
  t = t.replace(/\bkrdo\b/g, "karo");
  t = t.replace(/\b(badbu|bad-?boo)\b/g, "badboo");
  t = t.replace(/\bbhee\b/g, "bhi");
  t = t.replace(/\bpaani\b/g, "pani");
  t = t.replace(/\b(pni|paney)\b/g, "pani");
  t = t.replace(/\b(bjl|bijlee)\b/g, "bijli");
  t = t.replace(/\b(srk|sark)\b/g, "sarak");
  return t;
}
var LANDMARK_NOUNS = {
  kelectric: "transformer|transfamer|khamb(?:a|ay|e)|pole|feeder|electricity pole",
  kwsc: "water pump|water tank|water pipe|water board|pani ki tanki|sewer|gutter|manhole",
  ssgc: "gas meter|gas pipeline|gas pipe|gas line|gas regulator",
  kmc: "road|sarak|bridge|pul|flyover|footpath",
  sswmb: "garbage dump|dustbin|kachra kundi|dumpster",
  sbca: "building|imarat|construction site|plaza"
};
var SPATIAL_TAIL = "ke\\s+(?:bilkul\\s+)?(?:paas|qareeb|samne|samnay|barabar|peeche|peechay|kinare|kinaray|agay|ooper|neechay)(?:\\s+(?:mein|me|par))?";
var LANDMARK_MASKS = Object.fromEntries(Object.entries(LANDMARK_NOUNS).map(([dept, asset]) => [
  dept,
  new RegExp(`\\b(?:(?:k-?electric|kwsc|ssgc|sswmb|sbca|kmc)\\s+ke\\s+)?(?:${asset})(?:\\s+aur\\s+(?:${asset}))*\\s+${SPATIAL_TAIL}\\b`, "g")
]));
var COORDINATED_LANDMARK_TAIL = new RegExp(`^(?:${Object.values(LANDMARK_NOUNS).join("|")})\\s+${SPATIAL_TAIL}\\b`, "i");
function domainEvidenceText(normalized, dept) {
  let evidence = normalized.replace(
    /\b(?:k-?electric|kmc|kw&?sc|water\s*board|ssgc|sswmb|sbca)\s+(?:(?:walon|staff|team|ko)\s+)*(?:bhi\s+)?(?:dekhein|dekhen|dekhain|sunein|sunain|bataya|kaha|ittila|letter\s+likha)\b/g,
    " "
  );
  const landmarkMask = LANDMARK_MASKS[dept];
  if (landmarkMask) evidence = evidence.replace(landmarkMask, (match, offset, source) => {
    const tail = source.slice(offset + match.length).trimStart();
    return /^(?:sparks?|sparking|leak|leakage|phat|burst|toot|gaddh[ae]|potholes?|blast|current|aag\s+laga)\b/i.test(tail) ? match : " ";
  });
  if (dept === "kelectric") {
    evidence = evidence.replace(/\bphase\s+\d+\b(?!\s*(?:gayab|band|missing|down|trip|fault|nahi\s+aa))/g, " ");
  } else if (dept === "kwsc") {
    evidence = evidence.replace(/\bwater\s+pump\s+chowrangi\b/g, " ").replace(/\bgas\s+(?:(?:ka|ki|ke)\s+)?(?:distribution\s+)?(?:pipeline|pipe|line|mains?)\s+(?:mein|me|main)\s+(?:pani|water)\b/g, " ").replace(/\bgas\s+(?:(?:ka|ki|ke)\s+)?(?:distribution\s+)?(?:pipeline|pipe|line|mains?)\b/g, " ");
    if (/\bbarish\b/i.test(evidence) && /\b(?:road|sarak|drainage|naali|naala|nala)\b/i.test(evidence)) {
      evidence = evidence.replace(/\bpani\s+khara\b/g, " ");
    }
  } else if (dept === "kmc") {
    evidence = evidence.replace(/\b(?:main\s+)?(?:road|sarak|bridge|pul|footpath)(?:\s+(?:number|no\.?|#)\s*\d+)?\s+(?:ke\s+(?:paas|qareeb)|par|mein|me)(?:\s+(?:par|mein|me))*\s+(?=(?:bijli|taar|wire|transformer|feeder|gas|(?:pani|water)\s+(?:ki\s+)?(?:pipe|pipeline|line|main|supply)|sewer|gutter|kachra|kachray|garbage|waste|building|imarat)\b)/g, " ");
    if (/\b(?:sewer|gutter|sewerage)\b/i.test(normalized) && !/\b(?:gaddh[ae]|khadd[ae]|toot|dhans|pothole)\b/i.test(normalized)) {
      evidence = evidence.replace(/\bdarya\b/g, " ");
    }
  }
  return evidence;
}
function segmentSpansWithOffsets(text) {
  const raw = text;
  if (!raw.trim()) return [];
  const splitterRegex = /(?:,\s*(?:aur\s+(?:is\s+ke\s+)?sath\s+sath|sath\s+sath\s+(?:doosri\s+taraf|mazeed)?|mazeed\s+(?:yeh\s+ke|teesra|chotha)?|doosra\s+(?:bara\s+)?masla|teesra\s+(?:bara\s+)?(?:masla|nuqs|issue)|chotha\s+(?:bara\s+)?(?:masla|nuqs|azaab|issue)|aakhri\s+(?:masla|chotha\s+azaab|nuqs)|pados\s+wali\s+gali\s+mein|doosri\s+taraf|aur\s+alag\s+se|alag\s+se|is\s+ke\s+ilawa|is\s+ke\s+sath\s+sath|saath\s+mein)\b|\b(?:aur\s+(?:is\s+ke\s+)?sath\s+sath|sath\s+sath\s+(?:doosri\s+taraf|mazeed)?|mazeed\s+(?:yeh\s+ke|teesra|chotha)?|doosra\s+(?:bara\s+)?masla|teesra\s+(?:bara\s+)?(?:masla|nuqs|issue)|chotha\s+(?:bara\s+)?(?:masla|nuqs|azaab|issue)|aakhri\s+(?:masla|chotha\s+azaab|nuqs)|pados\s+wali\s+gali\s+mein|doosri\s+taraf|aur\s+alag\s+se|alag\s+se|is\s+ke\s+ilawa|is\s+ke\s+sath\s+sath|saath\s+mein|aur\s+saath\s+wali|lekin|magar|but|however|balke|balkay)\b|(?<!\d)\.(?!\d)\s*|[?!;]+\s*|\n+)/gi;
  const spans = [];
  let lastEnd = 0;
  let match;
  while ((match = splitterRegex.exec(raw)) !== null) {
    const start = match.index;
    const end = splitterRegex.lastIndex;
    if (start > lastEnd) {
      const chunk = raw.slice(lastEnd, start).trim();
      if (chunk) {
        spans.push([lastEnd, start, raw.slice(lastEnd, start)]);
      }
    }
    lastEnd = end;
  }
  if (lastEnd < raw.length) {
    const chunk = raw.slice(lastEnd).trim();
    if (chunk) {
      spans.push([lastEnd, raw.length, raw.slice(lastEnd)]);
    }
  }
  const refinedSpans = [];
  for (const [sStart, sEnd, sText] of spans) {
    const aurRegex = /\s+aur\s+/gi;
    const aurMatches = [];
    let am;
    while ((am = aurRegex.exec(sText)) !== null) {
      aurMatches.push([am.index, aurRegex.lastIndex]);
    }
    if (aurMatches.length === 0) {
      refinedSpans.push([sStart, sEnd, sText]);
      continue;
    }
    let subLast = 0;
    const subChunks = [];
    for (const [aStart, aEnd] of aurMatches) {
      const leftPart = sText.slice(subLast, aStart);
      const rightPart = sText.slice(aEnd);
      if (COORDINATED_LANDMARK_TAIL.test(rightPart.trim())) continue;
      const leftDepts = quickDeptCheck(leftPart);
      const rightDepts = quickDeptCheck(rightPart);
      if (leftDepts.size > 0 && rightDepts.size > 0 && !areSetsEqual(leftDepts, rightDepts)) {
        subChunks.push([sStart + subLast, sStart + aStart, leftPart]);
        subLast = aEnd;
      }
    }
    if (subLast < sText.length) {
      subChunks.push([sStart + subLast, sEnd, sText.slice(subLast)]);
    }
    if (subChunks.length > 0) {
      refinedSpans.push(...subChunks);
    } else {
      refinedSpans.push([sStart, sEnd, sText]);
    }
  }
  return refinedSpans.length > 0 ? refinedSpans : [[0, raw.length, raw]];
}
function quickDeptCheck(clause) {
  const found = /* @__PURE__ */ new Set();
  const cNorm = normalizeRomanUrduText(clause);
  if (/\b(gas|sui\s*gas|natural\s*gas)\b/i.test(cNorm)) {
    found.add("ssgc");
  }
  for (const [dept, lex] of Object.entries(DOMAIN_EVIDENCE)) {
    if (dept === "kwsc" && /\b(gas|sui\s*gas)\b/i.test(cNorm) && !/\b(pani|water|sewer|gutter)\b/i.test(cNorm)) {
      continue;
    }
    const evidenceText = domainEvidenceText(cNorm, dept);
    for (const pat of lex.assets) {
      if (pat.test(evidenceText)) {
        found.add(dept);
        break;
      }
    }
  }
  return found;
}
function areSetsEqual(a, b) {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}
function analyzeComplaintRelationAware(text, complaintId = "comp_test") {
  const sanitized = (text || "").trim();
  const normFull = normalizeRomanUrduText(sanitized);
  const reasonTrace = [];
  for (const pat of OUT_OF_SCOPE_PATTERNS) {
    if (pat.test(normFull)) {
      const candidate = {
        span_id: "iss_0",
        span_start: 0,
        span_end: sanitized.length,
        span_text: sanitized,
        normalized_text: normFull,
        asset: "private_dwelling",
        defect_evidence: ["padosi pareshan kar raha hai"],
        is_actionable: false,
        negation_scope: false,
        is_historical_or_resolved: false,
        is_contextual_landmark: false,
        causal_relationship: null,
        decision_rationale: "Citizen grievance concerns private dispute outside civic municipal jurisdiction",
        responsible_department_candidate: null,
        mention_type: "out_of_scope",
        confidence: 0,
        reason_codes: ["OUT_OF_SCOPE_PRIVATE_DISPUTE"]
      };
      return {
        complaint_id: complaintId,
        sanitized_text: sanitized,
        issue_candidates: [candidate],
        edges: [
          {
            source_id: "iss_0",
            target_id: "iss_0",
            relation_type: "UNCERTAIN",
            description: "Out of scope private complaint"
          }
        ],
        proposed_departments: [],
        needs_review: true,
        review_reason: "OUT_OF_SCOPE",
        missing_public_location: false,
        relation_summary: "UNCERTAIN",
        reason_trace: ["Citizen complaint concerns private dispute outside civic municipal jurisdiction"]
      };
    }
  }
  const isVague = VAGUE_PATTERNS.some((pat) => pat.test(normFull));
  const hasAnyAsset = Object.values(DOMAIN_EVIDENCE).some(
    (lex) => lex.assets.some((pat) => pat.test(normFull))
  );
  if (isVague && !hasAnyAsset) {
    const candidate = {
      span_id: "iss_0",
      span_start: 0,
      span_end: sanitized.length,
      span_text: sanitized,
      normalized_text: normFull,
      asset: "none",
      defect_evidence: [],
      is_actionable: false,
      negation_scope: false,
      is_historical_or_resolved: false,
      is_contextual_landmark: false,
      causal_relationship: null,
      decision_rationale: "Input lacks actionable defect predicate or asset mention",
      responsible_department_candidate: null,
      mention_type: "vague_complaint",
      confidence: 0,
      reason_codes: ["VAGUE_NO_DEFECT_SPECIFIED"]
    };
    return {
      complaint_id: complaintId,
      sanitized_text: sanitized,
      issue_candidates: [candidate],
      edges: [
        {
          source_id: "iss_0",
          target_id: "iss_0",
          relation_type: "UNCERTAIN",
          description: "Vague complaint without knowable defect"
        }
      ],
      proposed_departments: [],
      needs_review: true,
      review_reason: "UNCERTAIN_DEFECT",
      missing_public_location: true,
      relation_summary: "UNCERTAIN",
      reason_trace: ["Input lacks actionable defect predicate or asset mention"]
    };
  }
  const isSharedIncident = /\bpipe\s*(?:bhi\s*)?replace\b/i.test(normFull) && /\broad\s*(?:bhi\s*)?(?:dubara\s*)?banao\b/i.test(normFull) || /\bdono\s*pipe\s*aur\s*road\s*repair\b/i.test(normFull);
  const isSpatialProximityOnly = /\bpole\s*ke\s*paas\s*kachra\b/i.test(normFull) && (/\bpole\s*kharab\s*nahi\b/i.test(normFull) || !/\b(spark|taar|wire|current|blast)\b/i.test(normFull));
  let recipientDept = null;
  for (const [pat, dTarget] of RECIPIENT_PATTERNS) {
    if (pat.test(normFull)) {
      recipientDept = dTarget;
      break;
    }
  }
  const hasRecipientPreamble = recipientDept !== null && (/\blekin\s+hamari\s+complaint\b/i.test(normFull) || /\bpar\s+asal\s+issue\b/i.test(normFull) || /\bko\s+bhi\s+bataya\s+tha\b/i.test(normFull) || /\bko\s+letter\s+likha\s+tha\b/i.test(normFull));
  const negatedDepts = /* @__PURE__ */ new Set();
  for (const [dept, lex] of Object.entries(DOMAIN_EVIDENCE)) {
    if (lex.denials.some((den) => den.test(normFull))) {
      negatedDepts.add(dept);
    }
  }
  const hasCausalConsequence = CONSEQUENCE_INDICATORS.some((pat) => pat.test(normFull));
  const hasElectricEvidence = DOMAIN_EVIDENCE.kelectric.assets.some((pat) => pat.test(domainEvidenceText(normFull, "kelectric")));
  const hasWaterMotorSymptom = hasElectricEvidence && /\b(?:pani\s+ki\s+)?motor\s+(?:band|nahi\s*chal|ruk\s*gayi|kharab)\b|\bwater\s*pump\s*band\b/i.test(
    normFull
  );
  const edges = [];
  const spanTuples = segmentSpansWithOffsets(sanitized);
  const candidates = [];
  for (let idx = 0; idx < spanTuples.length; idx++) {
    const [sStart, sEnd, sRaw] = spanTuples[idx];
    const sNorm = normalizeRomanUrduText(sRaw);
    for (const [dept, lex] of Object.entries(DOMAIN_EVIDENCE)) {
      const evidenceText = domainEvidenceText(sNorm, dept);
      const isHistMatch = HISTORICAL_RESOLVED_PATTERNS.some((hp) => hp.test(sNorm));
      const isDenialMatch = lex.denials.some((den) => den.test(sNorm));
      const hasDeptAssetInClause = lex.assets.some((p) => p.test(sNorm));
      if (isDenialMatch || isHistMatch && hasDeptAssetInClause) {
        const isHist = isHistMatch;
        candidates.push({
          span_id: `iss_${idx}_${dept}`,
          span_start: sStart,
          span_end: sEnd,
          span_text: sRaw.trim(),
          normalized_text: sNorm,
          asset: dept,
          defect_evidence: [isHist ? "historical_or_resolved" : "explicitly_negated"],
          is_actionable: false,
          negation_scope: true,
          is_historical_or_resolved: isHist,
          is_contextual_landmark: false,
          causal_relationship: null,
          decision_rationale: isHist ? `Past issue for ${dept.toUpperCase()} reported resolved/repaired; not currently actionable` : `Explicit denial of active defect for ${dept.toUpperCase()}`,
          responsible_department_candidate: dept,
          mention_type: "negated_mention",
          department: dept,
          confidence: 0,
          reason_codes: [isHist ? `HISTORICAL_RESOLVED_${dept.toUpperCase()}` : `EXPLICIT_DENIAL_${dept.toUpperCase()}`]
        });
        continue;
      }
      if (hasRecipientPreamble && recipientDept === dept && !lex.defects.some((pat) => pat.test(sNorm))) {
        candidates.push({
          span_id: `iss_${idx}_${dept}`,
          span_start: sStart,
          span_end: sEnd,
          span_text: sRaw.trim(),
          normalized_text: sNorm,
          asset: dept,
          defect_evidence: ["recipient_mention_only"],
          is_actionable: false,
          negation_scope: false,
          is_historical_or_resolved: false,
          is_contextual_landmark: false,
          causal_relationship: null,
          decision_rationale: `Agency ${dept.toUpperCase()} mentioned as recipient/addressee only, not an active defect`,
          responsible_department_candidate: dept,
          mention_type: "recipient_mention",
          department: dept,
          confidence: 0,
          reason_codes: [`RECIPIENT_ONLY_${dept.toUpperCase()}`]
        });
        continue;
      }
      const isLandmarkCandidate = isSpatialProximityOnly && dept === "kelectric" || LANDMARK_MASKS[dept] && new RegExp(LANDMARK_MASKS[dept].source, "i").test(sNorm) && !lex.defects.some((pat) => pat.test(sNorm));
      if (isLandmarkCandidate) {
        candidates.push({
          span_id: `iss_${idx}_${dept}`,
          span_start: sStart,
          span_end: sEnd,
          span_text: sRaw.trim(),
          normalized_text: sNorm,
          asset: dept === "kelectric" ? "pole" : dept,
          defect_evidence: ["spatial_landmark_only"],
          is_actionable: false,
          negation_scope: false,
          is_historical_or_resolved: false,
          is_contextual_landmark: true,
          causal_relationship: null,
          decision_rationale: `Asset for ${dept.toUpperCase()} mentioned solely as spatial reference/landmark; no active physical defect`,
          responsible_department_candidate: dept,
          mention_type: "spatial_landmark",
          department: dept,
          confidence: 0,
          reason_codes: ["SPATIAL_LANDMARK_WITHOUT_DEFECT"]
        });
        continue;
      }
      if (dept === "kwsc" && hasWaterMotorSymptom && !hasIndependentWaterFault(sNorm)) {
        candidates.push({
          span_id: `iss_${idx}_${dept}`,
          span_start: sStart,
          span_end: sEnd,
          span_text: sRaw.trim(),
          normalized_text: sNorm,
          asset: "water_motor",
          defect_evidence: ["consequence_of_power_outage"],
          is_actionable: false,
          negation_scope: false,
          is_historical_or_resolved: false,
          is_contextual_landmark: false,
          causal_relationship: "consequence_of_root",
          causal_target_dept: "kelectric",
          decision_rationale: "Private water pump/motor non-operation caused by electric power outage; root cause is electric",
          responsible_department_candidate: dept,
          mention_type: "consequence",
          department: dept,
          confidence: 0,
          reason_codes: ["CONSEQUENCE_WATER_MOTOR_SYMPTOM"]
        });
        continue;
      }
      if (dept === "kmc" && /^(?:footpath\s+aur\s+road\s+par|sarak\s+par|road\s+par)\b/i.test(sNorm)) {
        const dHits = lex.defects.filter((pat) => pat.test(sNorm));
        if (dHits.length === 0) {
          continue;
        }
      }
      if (dept === "kwsc" && /\bwater\s*pump\s*chowrangi\b/i.test(sNorm) && !/\b(pani|paani|sewer|gutter|supply|manhole|leak|leakage|burst|choke)\b/i.test(sNorm)) {
        continue;
      }
      if (dept === "kwsc" && /\b(gas|sui\s*gas)\b/i.test(sNorm) && !/\b(pani|water|sewer|gutter)\b/i.test(sNorm)) {
        continue;
      }
      if (dept === "ssgc" && !/\b(gas|chulha|flame|sui\s*gas|natural\s*gas)\b/i.test(normFull)) {
        continue;
      }
      if (dept === "kmc" && /\b(taar|wire|bijli)\b/i.test(sNorm) && !/\b(sarak|sadak|road|footpath|street\s*lights?|naali|naala|drainage)\b/i.test(sNorm)) {
        continue;
      }
      const assetHits = lex.assets.filter((pat) => pat.test(evidenceText));
      const defectHits = lex.defects.filter((pat) => pat.test(evidenceText));
      if (assetHits.length > 0 && defectHits.length > 0) {
        const isCausalRoot = hasCausalConsequence && (dept === "kelectric" || dept === "kwsc");
        candidates.push({
          span_id: `iss_${idx}_${dept}`,
          span_start: sStart,
          span_end: sEnd,
          span_text: sRaw.trim(),
          normalized_text: sNorm,
          asset: dept,
          defect_evidence: defectHits.map((d) => d.source),
          is_actionable: true,
          negation_scope: false,
          is_historical_or_resolved: false,
          is_contextual_landmark: false,
          causal_relationship: isCausalRoot ? "root_cause" : "independent",
          decision_rationale: `Affirmative active municipal defect identified for ${dept.toUpperCase()}`,
          responsible_department_candidate: dept,
          mention_type: "actionable_defect",
          department: dept,
          confidence: 0.95,
          reason_codes: [`AFFIRMATIVE_DEFECT_${dept.toUpperCase()}`]
        });
        reasonTrace.push(`Actionable defect for ${dept.toUpperCase()} in span '${sRaw.trim()}'`);
      }
    }
  }
  let actionableDepts = Array.from(
    new Set(
      candidates.filter((c) => c.is_actionable && c.department).map((c) => c.department)
    )
  ).sort();
  if (actionableDepts.length === 0) {
    for (const [dept, lex] of Object.entries(DOMAIN_EVIDENCE)) {
      if (negatedDepts.has(dept)) continue;
      if (hasRecipientPreamble && recipientDept === dept) continue;
      if (isSpatialProximityOnly && dept === "kelectric") continue;
      if (dept === "kwsc" && hasWaterMotorSymptom && !hasIndependentWaterFault(normFull)) {
        continue;
      }
      if (dept === "kmc" && DOMAIN_EVIDENCE.kmc.denials.some((den) => den.test(normFull))) {
        if (!/\b(drainage\s*nala|drainage|street\s*lights?|naali|naala|nullah)\b/i.test(normFull)) {
          continue;
        }
      }
      if (dept === "kmc" && /\b(wire|taar)\b/i.test(normFull) && !/\b(gaddha|khadda|toot|dhans|pothole|sarak|sadak|road|footpath|street\s*lights?|naali|naala|drainage)\b/i.test(normFull)) {
        continue;
      }
      if (dept === "kwsc" && /\bwater\s*pump\s*chowrangi\b/i.test(normFull) && !/\b(pani|paani|sewer|gutter|supply|manhole|leak|leakage|burst|choke)\b/i.test(normFull)) {
        continue;
      }
      if (dept === "ssgc" && !/\b(gas|chulha|flame|sui\s*gas|natural\s*gas)\b/i.test(normFull)) continue;
      const evidenceText = domainEvidenceText(normFull, dept);
      const aHits = lex.assets.filter((pat) => pat.test(evidenceText));
      let dHits = lex.defects.filter((pat) => pat.test(evidenceText));
      if (dept === "kelectric" && hasWaterMotorSymptom && aHits.length > 0 && dHits.length === 0) {
        dHits = [/power_outage_causing_water_motor_failure/i];
      }
      if (aHits.length > 0 && dHits.length > 0) {
        const isCausalRoot = hasCausalConsequence && (dept === "kelectric" || dept === "kwsc");
        actionableDepts.push(dept);
        candidates.push({
          span_id: `iss_fb_${dept}`,
          span_start: 0,
          span_end: sanitized.length,
          span_text: sanitized,
          normalized_text: normFull,
          asset: dept,
          defect_evidence: dHits.map((d) => d.source),
          is_actionable: true,
          negation_scope: false,
          is_historical_or_resolved: false,
          is_contextual_landmark: false,
          causal_relationship: isCausalRoot ? "root_cause" : "independent",
          decision_rationale: `Affirmative municipal defect identified from full complaint text for ${dept.toUpperCase()}`,
          responsible_department_candidate: dept,
          mention_type: "actionable_defect",
          department: dept,
          confidence: 0.9,
          reason_codes: [`FULL_TEXT_AFFIRMATIVE_DEFECT_${dept.toUpperCase()}`]
        });
      }
    }
    actionableDepts = Array.from(new Set(actionableDepts)).sort();
  }
  const CAUSAL_CONNECTOR_REGEX = /\b(?:jis\s*(?:ki\s*)?wajah\s*se|us\s*(?:ki\s*)?wajah\s*se|is\s*(?:wajah\s*se|i?s?\s*liye)|isi\s*liye|ke\s*sabab|ke\s*natijay\s*mein)\b/i;
  const causalMatch = CAUSAL_CONNECTOR_REGEX.exec(normFull);
  if (causalMatch && !isSharedIncident) {
    const preText = normFull.slice(0, causalMatch.index);
    const postRaw = normFull.slice(causalMatch.index + causalMatch[0].length);
    const consequenceClause = postRaw.split(/[.\n;]|\b(?:lekin|magar|aur\s+alag\s+se|alag\s+se)\b/i)[0];
    const consequenceEnd = causalMatch.index + causalMatch[0].length + consequenceClause.length;
    const deptsInPre = /* @__PURE__ */ new Set();
    const deptsInConsequence = /* @__PURE__ */ new Set();
    for (const [d, lex] of Object.entries(DOMAIN_EVIDENCE)) {
      const preEv = domainEvidenceText(preText, d);
      if (lex.assets.some((p) => p.test(preEv)) && lex.defects.some((p) => p.test(preEv))) {
        deptsInPre.add(d);
      }
      const consEv = domainEvidenceText(consequenceClause, d);
      if (lex.assets.some((p) => p.test(consEv)) && lex.defects.some((p) => p.test(consEv))) {
        deptsInConsequence.add(d);
      }
    }
    for (const postDept of deptsInConsequence) {
      if (!deptsInPre.has(postDept)) {
        for (const preDept of deptsInPre) {
          for (const cand of candidates) {
            if (cand.department === postDept && cand.is_actionable && cand.span_start < consequenceEnd) {
              cand.is_actionable = false;
              cand.mention_type = "consequence";
              cand.causal_relationship = "consequence_of_root";
              cand.causal_target_dept = preDept;
              cand.decision_rationale = `Defect for ${postDept.toUpperCase()} is a stated consequence of ${preDept.toUpperCase()} root fault`;
            }
          }
          edges.push({
            source_id: preDept,
            target_id: postDept,
            relation_type: "CAUSES_CONTEXT_ONLY",
            description: `${postDept.toUpperCase()} is a stated consequence caused by ${preDept.toUpperCase()}`
          });
        }
      }
    }
    actionableDepts = Array.from(
      new Set(
        candidates.filter((c) => c.is_actionable && c.department).map((c) => c.department)
      )
    ).sort();
  }
  let relationSummary = "UNCERTAIN";
  if (isSharedIncident && actionableDepts.length >= 2) {
    relationSummary = "SAME_INCIDENT_DIFFERENT_REPAIRS";
    for (let i = 0; i < actionableDepts.length; i++) {
      for (let j = i + 1; j < actionableDepts.length; j++) {
        edges.push({
          source_id: actionableDepts[i],
          target_id: actionableDepts[j],
          relation_type: "SAME_INCIDENT_DIFFERENT_REPAIRS",
          description: "Shared physical incident requires separate distinct repairs"
        });
      }
    }
  } else if (actionableDepts.length > 1) {
    relationSummary = "INDEPENDENT";
    for (let i = 0; i < actionableDepts.length; i++) {
      for (let j = i + 1; j < actionableDepts.length; j++) {
        edges.push({
          source_id: actionableDepts[i],
          target_id: actionableDepts[j],
          relation_type: "INDEPENDENT",
          description: "Independent civic defects requiring separate municipal teams"
        });
      }
    }
  } else if (actionableDepts.length === 1) {
    if (isSpatialProximityOnly) {
      relationSummary = "SPATIAL_PROXIMITY_ONLY";
      edges.push({
        source_id: actionableDepts[0],
        target_id: "spatial",
        relation_type: "SPATIAL_PROXIMITY_ONLY",
        description: "Asset mentioned solely as landmark"
      });
    } else if (hasRecipientPreamble) {
      relationSummary = "RECIPIENT_ONLY";
      edges.push({
        source_id: actionableDepts[0],
        target_id: "recipient",
        relation_type: "RECIPIENT_ONLY",
        description: "Other department mentioned as recipient"
      });
    } else if (hasCausalConsequence || edges.some((e) => e.relation_type === "CAUSES_CONTEXT_ONLY")) {
      relationSummary = "CAUSES_CONTEXT_ONLY";
      if (!edges.some((e) => e.relation_type === "CAUSES_CONTEXT_ONLY")) {
        edges.push({
          source_id: actionableDepts[0],
          target_id: "consequence",
          relation_type: "CAUSES_CONTEXT_ONLY",
          description: "Root civic cause with non-actionable symptom"
        });
      }
    } else if (negatedDepts.size > 0) {
      relationSummary = "NEGATED";
      edges.push({
        source_id: actionableDepts[0],
        target_id: "negated",
        relation_type: "NEGATED",
        description: "Alternative department explicitly negated"
      });
    } else {
      relationSummary = "SINGLE";
      edges.push({
        source_id: actionableDepts[0],
        target_id: actionableDepts[0],
        relation_type: "SINGLE",
        description: "Single distinct municipal defect"
      });
    }
  } else {
    relationSummary = "UNCERTAIN";
    edges.push({
      source_id: "none",
      target_id: "none",
      relation_type: "UNCERTAIN",
      description: "No actionable civic defect identified"
    });
  }
  const hasSpecificLocation = LOCATION_INDICATORS.some((pat) => pat.test(normFull));
  const missingLocation = !hasSpecificLocation && actionableDepts.length > 0;
  if (missingLocation) {
    reasonTrace.push(
      "Complaint contains actionable defect but lacks specific public street/landmark details (INCOMPLETE_PUBLIC_LOCATION)"
    );
  }
  let needsReview = actionableDepts.length === 0;
  let reviewReason = needsReview ? "UNCERTAIN_DEFECT" : null;
  if (actionableDepts.length >= 1 && spanTuples.length > 1) {
    for (let sIdx = 0; sIdx < spanTuples.length; sIdx++) {
      const [, , stRaw] = spanTuples[sIdx];
      const stNorm = normalizeRomanUrduText(stRaw);
      const spanGrounded = candidates.some(
        (c) => c.span_id.startsWith(`iss_${sIdx}_`) && c.is_actionable && c.department && actionableDepts.includes(c.department)
      );
      if (!spanGrounded) {
        const isBenign = candidates.some(
          (c) => c.span_id.startsWith(`iss_${sIdx}_`) && ["consequence", "recipient_mention", "spatial_landmark", "negated_mention"].includes(
            c.mention_type
          )
        );
        if (!isBenign) {
          const precedingSeparator = sIdx > 0 ? sanitized.slice(spanTuples[sIdx - 1][1], spanTuples[sIdx][0]) : "";
          if (/\b(?:alag\s+se|doosra\s+masla|is\s+ke\s+ilawa)\b/i.test(precedingSeparator)) {
            needsReview = true;
            reviewReason = "INCOMPLETE_SECONDARY_ISSUE";
            reasonTrace.push("An explicitly declared secondary issue lacks a grounded municipal fault.");
            break;
          }
          const unroutedDeptsInSpan = /* @__PURE__ */ new Set();
          for (const [otherDept, oLex] of Object.entries(DOMAIN_EVIDENCE)) {
            if (!actionableDepts.includes(otherDept) && !oLex.denials.some((den) => den.test(stNorm))) {
              const evidenceText = domainEvidenceText(stNorm, otherDept);
              const hasAsset = oLex.assets.some((pat) => pat.test(evidenceText));
              const hasDefect = oLex.defects.some((pat) => pat.test(evidenceText));
              if (hasAsset && hasDefect) {
                unroutedDeptsInSpan.add(otherDept);
              }
            }
          }
          if (unroutedDeptsInSpan.size > 0) {
            needsReview = true;
            reviewReason = "POSSIBLE_UNROUTED_SECONDARY_ISSUE";
            reasonTrace.push(
              `Secondary clause contains unrouted civic defect indicators for ${Array.from(unroutedDeptsInSpan).sort().join(", ")}; flagged for human triage (POSSIBLE_UNROUTED_SECONDARY_ISSUE)`
            );
            break;
          }
        }
      }
    }
  }
  if (/\b(?:aur\s+alag(?:\s+se)?|alag\s+se|doosra\s+masla(?:\s+ye\s+hai\s+ke)?|is\s+ke\s+ilawa|lekin|magar)\W*$/i.test(normFull)) {
    needsReview = true;
    reviewReason = "INCOMPLETE_SECONDARY_ISSUE";
    reasonTrace.push("Complaint ends at an unfinished issue connector; a missing fault cannot be inferred.");
  }
  return {
    complaint_id: complaintId,
    sanitized_text: sanitized,
    issue_candidates: candidates,
    edges,
    proposed_departments: actionableDepts,
    needs_review: needsReview,
    review_reason: reviewReason,
    missing_public_location: missingLocation,
    relation_summary: relationSummary,
    reason_trace: reasonTrace
  };
}
var DECISION_POLICY = "v11_hybrid_ml_relation_v9";
var ROAD_LOCATION = /\b(?:road|sarak|sadak|foot\s*path|bridge|pul|chowk|chauraha|flyover|underpass)(?:\s+(?:number|no\.?|#)\s*\d+)?\s+(?:par|pe|per|mein|me|ke\s+(?:paas|qareeb))\b/g;
function hasDomainKeywordSupport(lowText, dept, hasGroundedIssue) {
  const lexicon = DOMAIN_EVIDENCE[dept];
  if (!lexicon) return true;
  const clauses = segmentSpansWithOffsets(lowText).map(([, , clause]) => clause);
  const assetClauses = clauses.map((clause) => domainEvidenceText(clause, dept)).filter((clause) => lexicon.assets.some((p) => p.test(clause)));
  if (assetClauses.length) {
    return assetClauses.some((clause) => {
      if (lexicon.defects.some((pattern) => pattern.test(clause))) return true;
      if (/\b(?:dekha|dekhi|dekhe)\s+tha\b/i.test(clause)) return false;
      if (/\b(?:pata|maloom|samajh)\s*na?h?i\b[^.!?;]{0,60}\b(?:ya|or)\b/i.test(clause)) return false;
      if (/\b(?:pata|maloom|samajh)\s*na?h?i\b.*\b(?:kya|kahan|kis)\s+(?:masla|kharabi|wajah|fault)\b/i.test(clause) && !lexicon.defects.some((p) => p.test(clause)))
        return false;
      if (dept !== "kmc") return true;
      const outsideAddress = clause.replace(ROAD_LOCATION, " ");
      return lexicon.assets.some((pattern) => pattern.test(outsideAddress));
    });
  }
  const contextOnlyAsset = clauses.some((clause) => lexicon.assets.some((p) => p.test(clause)));
  return !hasGroundedIssue && !contextOnlyAsset && lexicon.defects.some((p) => p.test(domainEvidenceText(lowText, dept)));
}
function extractV11Features(text, artifact) {
  const textLower = (text || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").trim();
  const wordVocabSize = Object.keys(artifact.word_vocab).length;
  const charVocabSize = Object.keys(artifact.char_vocab).length;
  const totalFeatures = wordVocabSize + charVocabSize;
  const featureVector = new Float64Array(totalFeatures);
  const wordTokens = textLower.match(/[\p{L}\p{N}_]{2,}/gu) || [];
  const wordCounts = /* @__PURE__ */ new Map();
  for (let i = 0; i < wordTokens.length; i++) {
    const uni = wordTokens[i];
    const uniIdx = artifact.word_vocab[uni];
    if (typeof uniIdx === "number") {
      wordCounts.set(uniIdx, (wordCounts.get(uniIdx) ?? 0) + 1);
    }
    if (i < wordTokens.length - 1) {
      const bi = `${uni} ${wordTokens[i + 1]}`;
      const biIdx = artifact.word_vocab[bi];
      if (typeof biIdx === "number") {
        wordCounts.set(biIdx, (wordCounts.get(biIdx) ?? 0) + 1);
      }
    }
  }
  let wordNormSq = 0;
  for (const [col, count] of wordCounts.entries()) {
    const tf = 1 + Math.log(count);
    const val = tf * artifact.word_idf[col];
    featureVector[col] = val;
    wordNormSq += val * val;
  }
  const wordNorm = Math.sqrt(wordNormSq);
  if (wordNorm > 0) {
    for (const col of wordCounts.keys()) {
      featureVector[col] /= wordNorm;
    }
  }
  const charOffset = wordVocabSize;
  const wsTokens = textLower.split(/\s+/).filter(Boolean);
  const charCounts = /* @__PURE__ */ new Map();
  for (const word of wsTokens) {
    const padded = Array.from(` ${word} `);
    const len = padded.length;
    for (let n = 3; n <= 5; n++) {
      for (let i = 0; i <= len - n; i++) {
        const sub = padded.slice(i, i + n).join("");
        const col = artifact.char_vocab[sub];
        if (typeof col === "number") {
          charCounts.set(col, (charCounts.get(col) ?? 0) + 1);
        }
      }
    }
  }
  let charNormSq = 0;
  for (const [col, count] of charCounts.entries()) {
    const tf = 1 + Math.log(count);
    const val = tf * artifact.char_idf[col];
    featureVector[charOffset + col] = val;
    charNormSq += val * val;
  }
  const charNorm = Math.sqrt(charNormSq);
  if (charNorm > 0) {
    for (const col of charCounts.keys()) {
      featureVector[charOffset + col] /= charNorm;
    }
  }
  return featureVector;
}
function predictV11RawProbabilities(features, artifact) {
  const result = {};
  for (let j = 0; j < artifact.departments.length; j++) {
    const dept = artifact.departments[j];
    const deptClf = artifact.classifiers[j];
    if (deptClf.calibrated && deptClf.calibrated.length > 0) {
      const folds = deptClf.calibrated;
      let sumProb = 0;
      for (let k = 0; k < folds.length; k++) {
        const fold = folds[k];
        const coef = fold.coef;
        let df = fold.intercept[0] ?? 0;
        for (let i = 0; i < coef.length; i++) {
          const fi = features[i];
          if (fi !== 0) {
            df += coef[i] * fi;
          }
        }
        const z = fold.a * df + fold.b;
        const prob = 1 / (1 + Math.exp(z));
        sumProb += prob;
      }
      result[dept] = sumProb / folds.length;
    } else if (deptClf.coef && deptClf.intercept) {
      let score = deptClf.intercept[0] ?? 0;
      const coef = deptClf.coef;
      for (let i = 0; i < coef.length; i++) {
        const fi = features[i];
        if (fi !== 0) {
          score += coef[i] * fi;
        }
      }
      result[dept] = 1 / (1 + Math.exp(-score));
    } else {
      result[dept] = 0;
    }
  }
  return result;
}
function resolveV11CivicRelations(text, rawProbs) {
  const probs = { ...rawProbs };
  const notes = [];
  const low = (text || "").toLowerCase();
  const englishPower = /\b(?:load\s*shedding|power\s*cut|continuous\s+power\s+cut|feeder\s+down|feeder\s+tripping)\b/i;
  const englishBuilding = /\b(?:stop-work\s*order|seal\s+the\s+premises|unauthorized\s+construction|demolition\s+order)\b/i;
  if (englishPower.test(low)) {
    probs.kelectric = Math.max(probs.kelectric ?? 0, 0.85);
    notes.push("Boosted K-Electric: English power terms detected");
  }
  if (englishBuilding.test(low)) {
    probs.sbca = Math.max(probs.sbca ?? 0, 0.85);
    notes.push("Boosted SBCA: English building control terms detected");
  }
  const waterPressure = /\b(?:water|pani|paani)(?:\s+supply)?(?:\s+ka)?\s+(?:intihai\s+|bohot\s+|bht\s+)?(?:low|kam|zero)\s+pressure\b|\b(?:water|pani|paani)\s+(?:ka\s+)?pressure\b|\bpressure\s+(?:intihai\s+)?kam\s+hai\s+(?:pani|motor)\b|\bpressure\s+intihai\s+kam\s+hai\s+motor\b/i;
  const gasEvidence = /\b(?:gas|sui\s*gas|chulha|stove|gas\s*meter|flame|methane)\b/i;
  if (waterPressure.test(low) && !gasEvidence.test(low)) {
    if ((probs.ssgc ?? 0) > 0.1) {
      probs.ssgc = 0.05;
      notes.push("Suppressed SSGC: 'pressure' refers to water supply, not gas");
    }
  }
  const buildingExcavation = /\b(?:basement|foundation|shoring|building|house|makan|wall|deewar|pillar)\b.*\b(?:excavation|khudai)\b|\b(?:excavation|khudai)\b.*\b(?:basement|foundation|shoring|building|house|wall|deewar|crack)\b/i;
  if (buildingExcavation.test(low) && !gasEvidence.test(low)) {
    if ((probs.ssgc ?? 0) > 0.1) {
      probs.ssgc = 0.05;
      notes.push("Suppressed SSGC: Excavation relates to building construction, no gas pipeline mentioned");
    }
  }
  const electricalHazard = /\b(?:wire|taar|taaren|cable|pole|khamba|transformer|current|sparks?|snapping)\b/i;
  const roadStructuralDefect = /\b(?:khadda|khadday|gadda|gadday|pothole|potholes|toota|tooti|toote|tuta|tuti|tute|toot\s*phoot|tut\s*phut|damaged?|crater|dhans|asphalt|carpeting|encroachment|thela|vendor)\b|\b(?:road|sarak|sadak|rod|gali|foot\s*path)\b[^\.\,\;]{0,40}\b(?:toot|tut)\b|\b(?:toot|tut)\b[^\.\,\;]{0,40}\b(?:road|sarak|sadak|rod|gali|foot\s*path)\b/i;
  if (electricalHazard.test(low)) {
    if (!roadStructuralDefect.test(low)) {
      if ((probs.kmc ?? 0) > 0.15) {
        probs.kmc = 0.05;
        notes.push("Suppressed KMC: Road/footpath is location of electrical hazard without structural road defect");
      }
    }
  }
  const wasteEvidence = /\b(?:kachra|kachray|garbage|trash|safai|dustbin|dhair|dumper|sweeper|malba|kura|dumpster|dumped|waste)\b/i;
  if ((probs.sswmb ?? 0) > 0.2 && !wasteEvidence.test(low)) {
    probs.sswmb = 0.05;
    notes.push("Suppressed SSWMB: No affirmative waste/garbage tokens found");
  }
  const motorConsequence = /\b(?:pani\s+ki\s+)?motor\s+(?:nahi\s+chal\s+rahi|band\s+hai|ruk\s+gai)\b|\bwater\s+pump\s+band\b/i;
  if ((probs.kelectric ?? 0) > 0.4 && motorConsequence.test(low)) {
    if (!/\b(?:sarkari|main|public)\s+(?:water\s+)?(?:line|pipe|pipeline)\b|\bpani\s+ki\s+supply\s+band\b/i.test(low)) {
      if ((probs.kwsc ?? 0) > 0.2) {
        probs.kwsc = Math.min(probs.kwsc ?? 0, 0.15);
        notes.push("Suppressed KWSC: Domestic water motor failure is downstream symptom of power outage");
      }
    }
  }
  const trafficConsequence = /\b(?:traffic\s+jam|gariyan\s+phans\s+rahi|gariyan\s+ruk\s+rahi)\b/i;
  const roadActualDamage = /\b(?:sarak|road)\s+(?:dhans\s+gai|toot\s+gai|baith\s+gai|khadday\s+par\s+gaye|parat\s+ukhad\s+gai)\b|\b(?:pothole|khadda|gadda|crater|asphalt|footpath\s+toot)\b/i;
  if ((probs.kwsc ?? 0) > 0.4 && trafficConsequence.test(low)) {
    if (!roadActualDamage.test(low) && !/\b(?:sarak|road)\s+(?:kharab|tooti)\b/i.test(low)) {
      if ((probs.kmc ?? 0) > 0.2) {
        probs.kmc = Math.min(probs.kmc ?? 0, 0.15);
        notes.push("Suppressed KMC: Traffic congestion is downstream effect of sewer overflow");
      }
    }
  }
  const wetRoadOnly = /\broad\s+geeli\s+hai\b|\bsarak\s+par\s+pani\s+hai\b/i;
  if ((probs.kwsc ?? 0) > 0.4 && wetRoadOnly.test(low)) {
    if (!roadActualDamage.test(low)) {
      probs.kmc = Math.min(probs.kmc ?? 0, 0.15);
      notes.push("Suppressed KMC: Road is wet from water pipe leak without structural pavement damage");
    }
  }
  const explicitDeptDenials = [
    {
      dept: "ssgc",
      pattern: /\b(?:ye\s+)?gas\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\bgas\s+bilkul\s+theek\s+hai\b/i
    },
    {
      dept: "kmc",
      pattern: /\b(?:ye\s+)?(?:sarak|road|sadak)\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\b(?:sarak|road|sadak)\s+(?:bilkul\s+)?theek\s+hai\b|\b(?:koi\s+)?(?:khadda|gadda|damage)\s+nahi\b|\broad\s+kharab\s+nahi\b/i
    },
    {
      dept: "kelectric",
      pattern: /\b(?:ye\s+)?(?:bijli|light|electric)\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\btaar\s+(?:safe|theek)\s+hai\b|\bwire\s+se\s+khatra\s+nahi\b/i
    },
    {
      dept: "kwsc",
      pattern: /\b(?:ye\s+)?(?:pani|water|sewer|gutter)\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\bpaani\s+theek\s+hai\b/i
    },
    {
      dept: "sswmb",
      pattern: /\b(?:ye\s+)?(?:kachra|garbage|safai)\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\bkachra\s+nahi\s+hai\b|\bsafai\s+theek\s+hai\b/i
    },
    {
      dept: "sbca",
      pattern: /\b(?:ye\s+)?(?:building|construction)\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\bbuilding\s+theek\s+hai\b|\bkoi\s+crack\s+nahi\b/i
    }
  ];
  for (const { dept, pattern } of explicitDeptDenials) {
    if (pattern.test(low)) {
      probs[dept] = 0.05;
      notes.push(`Suppressed ${dept}: Explicit denial of issue or confirmed defect-free`);
    }
  }
  const gasLeakDenial = /\bgas\s+(?:leak|leek)\s+nahi\b|\bboo\s+(?:bilkul\s+)?nahi\b|\bkoi\s+leakage\s+nahi\b/i;
  if (gasLeakDenial.test(low)) {
    notes.push("Noted: Gas leak explicitly denied");
  }
  const recipientMentions = [
    {
      dept: "kelectric",
      mention: /\bk-?electric\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:bijli|taar|voltage|transformer|light|current|feeder|meter|power|load\s*shedding)\b/i
    },
    {
      dept: "kmc",
      mention: /\bkmc\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:sarak|road|sadak|footpath|flyover|bridge|khadda|pothole|underpass|street\s*light)\b/i
    },
    {
      dept: "kwsc",
      mention: /\b(?:kwsc|kwsb|water\s+board)\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:pani|paani|water|sewer|sewerage|gutter|gatar|line\s+phat|pipe|drain)\b/i
    },
    {
      dept: "ssgc",
      mention: /\bssgc\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:gas|sui\s*gas|cylinder|chulha|pipeline|meter)\b/i
    },
    {
      dept: "sswmb",
      mention: /\bsswmb\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:kachra|garbage|trash|safai|dustbin|dhair|dumper|sweeper)\b/i
    },
    {
      dept: "sbca",
      mention: /\bsbca\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:building|imarat|construction|floor|chath|daraar|crack|demolition)\b/i
    }
  ];
  for (const { dept, mention, fault } of recipientMentions) {
    if (mention.test(low) && !fault.test(low)) {
      probs[dept] = 0.05;
      notes.push(`Suppressed ${dept}: Entity addressed as message recipient, not fault owner`);
    }
  }
  const buildingEvidence = /\b(?:building|imarat|construction|floor|chath|daraar|crack|demolition|basement|pillar|plaza|makan|plot|premises|shutter)\b/i;
  if ((probs.ssgc ?? 0) > 0.2 && !gasEvidence.test(low)) {
    probs.ssgc = 0.05;
    notes.push("Suppressed SSGC: No affirmative gas infrastructure tokens found");
  }
  if ((probs.sbca ?? 0) > 0.2 && !buildingEvidence.test(low)) {
    probs.sbca = 0.05;
    notes.push("Suppressed SBCA: No affirmative building control tokens found");
  }
  return { resolvedProbs: probs, notes };
}
function classifyClauseLevel(text, artifact, relationResult, suppressed, alreadySelected) {
  const clauseSelectedDepartments = [];
  const clauseNotes = [];
  const spans = segmentSpansWithOffsets(text);
  if (spans.length <= 1) {
    return { clauseSelectedDepartments, clauseNotes };
  }
  for (let idx = 0; idx < spans.length; idx++) {
    const [, , clauseRaw] = spans[idx];
    const clauseNorm = normalizeRomanUrduText(clauseRaw).trim();
    const words3 = clauseNorm.split(/\s+/).filter(Boolean);
    if (words3.length < 3) continue;
    const clauseFeatures = extractV11Features(clauseNorm, artifact);
    const clauseRawProbs = predictV11RawProbabilities(clauseFeatures, artifact);
    const { resolvedProbs: clauseCivicProbs } = resolveV11CivicRelations(clauseNorm, clauseRawProbs);
    for (const dept of artifact.departments) {
      if (suppressed.includes(dept) || alreadySelected.includes(dept)) continue;
      if (relationResult.issue_candidates.some((c) => c.department === dept && c.span_id.startsWith(`iss_${idx}_`) && (c.negation_scope || c.mention_type === "negated_mention"))) continue;
      const thresh = artifact.thresholds[dept] ?? 0.5;
      if (clauseCivicProbs[dept] >= thresh) {
        const lex = DOMAIN_EVIDENCE[dept];
        const evidence = domainEvidenceText(clauseNorm, dept);
        if (!lex || !lex.assets.some((p) => p.test(evidence)) || !lex.defects.some((p) => p.test(evidence))) {
          continue;
        }
        if (hasDomainKeywordSupport(clauseNorm, dept, false)) {
          if (!clauseSelectedDepartments.includes(dept)) {
            clauseSelectedDepartments.push(dept);
            clauseNotes.push(
              `Clause-level ML selected ${dept.toUpperCase()} in span '${clauseRaw.trim()}' (prob: ${clauseCivicProbs[dept].toFixed(2)})`
            );
          }
        }
      }
    }
  }
  return { clauseSelectedDepartments, clauseNotes };
}
function classifyV11RelationAware(text, artifact, complaintId) {
  const features = extractV11Features(text, artifact);
  const rawProbabilities = predictV11RawProbabilities(features, artifact);
  const { resolvedProbs: civicProbs, notes: civicNotes } = resolveV11CivicRelations(text, rawProbabilities);
  const relationResult = analyzeComplaintRelationAware(text, complaintId);
  const notes = [...relationResult.reason_trace, ...civicNotes];
  const mlSelected = [];
  const ruleSelected = [...relationResult.proposed_departments];
  const suppressed = [];
  if (relationResult.needs_review && relationResult.review_reason === "OUT_OF_SCOPE") {
    return {
      departments: [],
      probabilities: { ...civicProbs },
      rawProbabilities,
      relation: relationResult.relation_summary,
      issueCandidates: relationResult.issue_candidates,
      edges: relationResult.edges,
      needsReview: true,
      reviewReason: "OUT_OF_SCOPE",
      missingPublicLocation: false,
      notes: [...notes, "Decision Policy: Protected out-of-scope non-municipal grievance from auto-routing"],
      modelVersion: artifact.version,
      decisionPolicy: DECISION_POLICY,
      mlSelectedDepartments: [],
      clauseSelectedDepartments: [],
      ruleSelectedDepartments: [],
      suppressedDepartments: [],
      finalReason: "Out-of-scope non-municipal grievance routed to administrative triage"
    };
  }
  for (const edge of relationResult.edges) {
    if (edge.relation_type === "CAUSES_CONTEXT_ONLY" && edge.target_id && edge.target_id !== "consequence") {
      const targetDept = edge.target_id;
      if (artifact.departments.includes(targetDept) && !suppressed.includes(targetDept) && !ruleSelected.includes(targetDept)) {
        suppressed.push(targetDept);
        notes.push(`Suppressed ${targetDept.toUpperCase()} via relation edge: secondary consequence of ${edge.source_id.toUpperCase()}`);
      }
    }
  }
  for (const cand of relationResult.issue_candidates) {
    if (cand.department && !suppressed.includes(cand.department) && !ruleSelected.includes(cand.department)) {
      if (cand.mention_type === "consequence") {
        suppressed.push(cand.department);
        notes.push(`Suppressed ${cand.department.toUpperCase()}: candidate identified as causal consequence symptom`);
      } else if (cand.mention_type === "negated_mention" || cand.negation_scope) {
        suppressed.push(cand.department);
        notes.push(`Suppressed ${cand.department.toUpperCase()}: explicitly negated or historically resolved defect`);
      } else if (cand.mention_type === "recipient_mention" || cand.mention_type === "spatial_landmark") {
        suppressed.push(cand.department);
        notes.push(`Suppressed ${cand.department.toUpperCase()}: context-only mention`);
      }
    }
  }
  for (const dept of artifact.departments) {
    const thresh = artifact.thresholds[dept] ?? 0.5;
    if (civicProbs[dept] >= thresh) {
      mlSelected.push(dept);
    }
  }
  const { clauseSelectedDepartments, clauseNotes } = classifyClauseLevel(
    text,
    artifact,
    relationResult,
    suppressed,
    ruleSelected
  );
  notes.push(...clauseNotes);
  const finalDepartments = [];
  const lowText = normalizeRomanUrduText(text);
  for (const dept of artifact.departments) {
    if (suppressed.includes(dept)) {
      continue;
    }
    const mlPass = mlSelected.includes(dept);
    const rulePass = ruleSelected.includes(dept);
    const clausePass = clauseSelectedDepartments.includes(dept);
    if (rulePass) {
      finalDepartments.push(dept);
    } else if (mlPass) {
      if (hasDomainKeywordSupport(lowText, dept, ruleSelected.length > 0)) {
        finalDepartments.push(dept);
      } else {
        notes.push(`Filtered unsupported ML candidate ${dept.toUpperCase()}: no domain asset or defect tokens present`);
      }
    } else if (clausePass) {
      finalDepartments.push(dept);
    }
  }
  finalDepartments.sort();
  const calibratedProbs = { ...civicProbs };
  for (const dept of artifact.departments) {
    const thresh = artifact.thresholds[dept] ?? 0.5;
    if (finalDepartments.includes(dept)) {
      calibratedProbs[dept] = Math.max(calibratedProbs[dept], thresh);
    } else {
      const maxPermitted = thresh * 0.4;
      calibratedProbs[dept] = Math.min(calibratedProbs[dept], maxPermitted);
    }
  }
  let needsReview = false;
  let reviewReason = null;
  if (finalDepartments.length === 0) {
    needsReview = true;
    reviewReason = relationResult.review_reason || "UNCERTAIN_DEFECT";
    notes.push("No actionable municipal department met confidence threshold or rule criteria (Needs Review)");
  } else if (relationResult.review_reason === "INCOMPLETE_SECONDARY_ISSUE") {
    needsReview = true;
    reviewReason = relationResult.review_reason;
  } else if (relationResult.needs_review && relationResult.review_reason === "POSSIBLE_UNROUTED_SECONDARY_ISSUE") {
    if (finalDepartments.length <= ruleSelected.length) {
      needsReview = true;
      reviewReason = "POSSIBLE_UNROUTED_SECONDARY_ISSUE";
    }
  }
  const finalReason = finalDepartments.length > 0 ? `Routed to [${finalDepartments.join(", ").toUpperCase()}] via hybrid ML-relation policy (ML: [${mlSelected.join(", ")}], Clause: [${clauseSelectedDepartments.join(", ")}], Rules: [${ruleSelected.join(", ")}])` : `Routing deferred to human review: ${reviewReason}`;
  const allDepts = ["kmc", "kwsc", "kelectric", "ssgc", "sswmb", "sbca"];
  const DEPT_NAMES_RECORD = {
    kelectric: "K-Electric",
    kmc: "Karachi Metropolitan Corporation (KMC)",
    kwsc: "Karachi Water & Sewerage Corporation (KWSC)",
    ssgc: "Sui Southern Gas Company (SSGC)",
    sswmb: "Sindh Solid Waste Management Board (SSWMB)",
    sbca: "Sindh Building Control Authority (SBCA)"
  };
  const decisionRecords = allDepts.map((d) => {
    const prob = calibratedProbs[d] ?? 0;
    const thresh = artifact.thresholds[d] ?? 0.25;
    const isSel = finalDepartments.includes(d);
    const isSupp = suppressed.includes(d);
    const status = isSel ? "SELECTED" : isSupp ? "SUPPRESSED" : "REJECTED";
    let source = "STATISTICAL_ML";
    let reason = "";
    if (isSel) {
      if (ruleSelected.includes(d) && mlSelected.includes(d)) {
        source = "HYBRID";
        reason = `Grounded affirmative civic defect and model passed decision threshold (prob: ${prob.toFixed(2)} >= ${thresh.toFixed(2)})`;
      } else if (ruleSelected.includes(d)) {
        source = "CIVIC_GROUNDING";
        reason = `Grounded independent civic defect in complaint text`;
      } else {
        source = "STATISTICAL_ML";
        reason = `Statistical ML candidate passed decision threshold (prob: ${prob.toFixed(2)} >= ${thresh.toFixed(2)})`;
      }
    } else if (isSupp) {
      source = "CAUSAL_SUPPRESSION";
      reason = `Suppressed ${d.toUpperCase()}: Causal symptom or contextual reference`;
    } else {
      source = "THRESHOLD_FAIL";
      reason = `Below decision threshold (prob: ${prob.toFixed(2)} < ${thresh.toFixed(2)})`;
    }
    return {
      department: d,
      departmentName: DEPT_NAMES_RECORD[d] || d.toUpperCase(),
      status,
      probability: prob,
      threshold: thresh,
      evidenceSpans: [],
      decisionSource: source,
      reason
    };
  });
  return {
    departments: finalDepartments,
    probabilities: calibratedProbs,
    rawProbabilities,
    thresholds: { ...artifact.thresholds },
    decisionRecords,
    relation: finalDepartments.length > 1 && relationResult.relation_summary !== "SAME_INCIDENT_DIFFERENT_REPAIRS" ? "INDEPENDENT" : relationResult.relation_summary,
    issueCandidates: relationResult.issue_candidates,
    edges: relationResult.edges,
    needsReview,
    reviewReason,
    missingPublicLocation: relationResult.missing_public_location,
    notes,
    modelVersion: artifact.version,
    decisionPolicy: DECISION_POLICY,
    mlSelectedDepartments: mlSelected,
    clauseSelectedDepartments,
    ruleSelectedDepartments: ruleSelected,
    suppressedDepartments: suppressed,
    finalReason
  };
}
var MAX_WORDS = 200;
var words = (text) => text.trim().split(/\s+/).filter(Boolean).length;
var WATER_POWER = {
  id: "water_power_relation",
  kind: "choice",
  prompt: {
    en: "Is the public water supply separately disrupted, or is water unavailable only because the electricity outage stopped your own pump?",
    ur: "\u06A9\u06CC\u0627 \u067E\u0627\u0646\u06CC \u06A9\u06CC \u0633\u0631\u06A9\u0627\u0631\u06CC \u0633\u067E\u0644\u0627\u0626\u06CC \u0627\u0644\u06AF \u0633\u06D2 \u0628\u0646\u062F \u06C1\u06D2\u060C \u06CC\u0627 \u0628\u062C\u0644\u06CC \u0646\u06C1 \u06C1\u0648\u0646\u06D2 \u06A9\u06CC \u0648\u062C\u06C1 \u0633\u06D2 \u0622\u067E \u06A9\u06CC \u0627\u067E\u0646\u06CC \u0645\u0648\u0679\u0631 \u0646\u06C1\u06CC\u06BA \u0686\u0644 \u0631\u06C1\u06CC\u061F",
    romanUrdu: "Kya public pani ki supply alag se band hai, ya sirf bijli na hone ki wajah se aap ki apni motor nahi chal rahi?"
  },
  options: [
    {
      value: "independent_supply",
      label: {
        en: "The public water supply has its own problem",
        ur: "\u067E\u0627\u0646\u06CC \u06A9\u06CC \u0633\u0631\u06A9\u0627\u0631\u06CC \u0633\u067E\u0644\u0627\u0626\u06CC \u06A9\u0627 \u0627\u0644\u06AF \u0645\u0633\u0626\u0644\u06C1 \u06C1\u06D2",
        romanUrdu: "Public pani ki supply ka alag masla hai"
      }
    },
    {
      value: "power_caused_motor",
      label: {
        en: "Only my pump stopped because of the power outage",
        ur: "\u0635\u0631\u0641 \u0628\u062C\u0644\u06CC \u0628\u0646\u062F \u06C1\u0648\u0646\u06D2 \u0633\u06D2 \u0645\u06CC\u0631\u06CC \u0645\u0648\u0679\u0631 \u0628\u0646\u062F \u06C1\u06D2",
        romanUrdu: "Sirf bijli band hone se meri motor band hai"
      }
    },
    {
      value: "unsure",
      label: {
        en: "I am not sure",
        ur: "\u0645\u062C\u06BE\u06D2 \u06CC\u0642\u06CC\u0646 \u0646\u06C1\u06CC\u06BA",
        romanUrdu: "Mujhe yaqeen nahi"
      }
    }
  ]
};
var INCOMPLETE_SECONDARY = {
  id: "incomplete_secondary_relation",
  kind: "details",
  prompt: {
    en: "You started mentioning an additional municipal issue. Please provide details about what else needs repair or attention.",
    ur: "\u0622\u067E \u0646\u06D2 \u0627\u06CC\u06A9 \u0627\u0648\u0631 \u0645\u0633\u0626\u0644\u06D2 \u06A9\u0627 \u0630\u06A9\u0631 \u0634\u0631\u0648\u0639 \u06A9\u06CC\u0627 \u062A\u06BE\u0627\u06D4 \u0628\u0631\u0627\u06C1 \u06A9\u0631\u0645 \u0628\u062A\u0627\u0626\u06CC\u06BA \u06A9\u06C1 \u0645\u0632\u06CC\u062F \u06A9\u0633 \u0686\u06CC\u0632 \u06A9\u06CC \u0645\u0631\u0645\u062A \u06CC\u0627 \u062A\u0648\u062C\u06C1 \u062F\u0631\u06A9\u0627\u0631 \u06C1\u06D2\u06D4",
    romanUrdu: "Aap ne aik aur maslay ka zikr shuru kiya tha. Meharbani karke wazeh karein ke doosra masla kya hai."
  }
};
var DESCRIBE_ISSUE = {
  id: "describe_issue",
  kind: "details",
  prompt: {
    en: "Please describe the specific public-service fault, including any separate problem that still needs to be fixed.",
    ur: "\u0628\u0631\u0627\u06C1 \u06A9\u0631\u0645 \u0633\u0631\u06A9\u0627\u0631\u06CC \u0633\u06C1\u0648\u0644\u062A \u06A9\u0627 \u0627\u0635\u0644 \u0645\u0633\u0626\u0644\u06C1 \u0627\u0648\u0631 \u06A9\u0648\u0626\u06CC \u0627\u0644\u06AF \u0645\u0633\u0626\u0644\u06C1 \u062C\u0633 \u06A9\u06CC \u0645\u0631\u0645\u062A \u0636\u0631\u0648\u0631\u06CC \u06C1\u06D2 \u0648\u0627\u0636\u062D \u06A9\u0631\u06CC\u06BA\u06D4",
    romanUrdu: "Meharbani karke public service ka asal masla aur koi alag fault jo abhi theek karna hai wazeh karein."
  }
};
function buildLandmarkQuestion(dept) {
  const deptUpper = dept.toUpperCase();
  return {
    id: "landmark_infrastructure_relation",
    kind: "choice",
    targetDept: dept,
    prompt: {
      en: `You mentioned a nearby ${deptUpper} asset. Is that infrastructure also damaged/faulty, or was it mentioned only as a nearby landmark?`,
      ur: `\u0622\u067E \u0646\u06D2 \u0642\u0631\u06CC\u0628\u06CC ${deptUpper} \u06A9\u0627 \u0630\u06A9\u0631 \u06A9\u06CC\u0627\u06D4 \u06A9\u06CC\u0627 \u0627\u0633 \u0645\u06CC\u06BA \u0628\u06BE\u06CC \u06A9\u0648\u0626\u06CC \u062E\u0631\u0627\u0628\u06CC \u06C1\u06D2\u060C \u06CC\u0627 \u06CC\u06C1 \u0635\u0631\u0641 \u0642\u0631\u06CC\u0628\u06CC \u0646\u0634\u0627\u0646/\u067E\u062A\u06D2 \u06A9\u06D2 \u0637\u0648\u0631 \u067E\u0631 \u0628\u062A\u0627\u06CC\u0627 \u06AF\u06CC\u0627 \u062A\u06BE\u0627\u061F`,
      romanUrdu: `Aap ne qareebi ${deptUpper} ka zikr kiya. Kya us mein bhi kharabi hai, ya sirf location nishani ke tor par bataya gaya tha?`
    },
    options: [
      {
        value: "landmark_only",
        label: {
          en: "Mentioned only as a landmark / location reference; not damaged",
          ur: "\u0635\u0631\u0641 \u067E\u062A\u06D2/\u0646\u0634\u0627\u0646 \u06A9\u06D2 \u0637\u0648\u0631 \u067E\u0631 \u0628\u062A\u0627\u06CC\u0627 \u06AF\u06CC\u0627\u061B \u06A9\u0648\u0626\u06CC \u062E\u0631\u0627\u0628\u06CC \u0646\u06C1\u06CC\u06BA",
          romanUrdu: "Sirf location reference ke tor par bataya; koi kharabi nahi"
        }
      },
      {
        value: "asset_also_defective",
        label: {
          en: "That asset is also damaged and requires department repair",
          ur: "\u0627\u0633 \u0645\u06CC\u06BA \u0628\u06BE\u06CC \u062E\u0631\u0627\u0628\u06CC \u06C1\u06D2 \u0627\u0648\u0631 \u0645\u062D\u06A9\u0645\u06C1 \u06A9\u06CC \u0645\u0631\u0645\u062A \u062F\u0631\u06A9\u0627\u0631 \u06C1\u06D2",
          romanUrdu: "Is mein bhi kharabi hai aur department ki repair chahiye"
        }
      },
      {
        value: "unsure",
        label: {
          en: "I am not sure",
          ur: "\u0645\u062C\u06BE\u06D2 \u06CC\u0642\u06CC\u0646 \u0646\u06C1\u06CC\u06BA",
          romanUrdu: "Mujhe yaqeen nahi"
        }
      }
    ]
  };
}
function buildHistoricalQuestion(dept) {
  const deptUpper = dept.toUpperCase();
  return {
    id: "resolved_historical_relation",
    kind: "choice",
    targetDept: dept,
    prompt: {
      en: `You mentioned a past issue concerning ${deptUpper}. Is that issue already resolved/repaired, or does it still require active repair?`,
      ur: `\u0622\u067E \u0646\u06D2 ${deptUpper} \u06A9\u06D2 \u0645\u0633\u0626\u0644\u06D2 \u06A9\u0627 \u0630\u06A9\u0631 \u06A9\u06CC\u0627\u06D4 \u06A9\u06CC\u0627 \u0648\u06C1 \u067E\u06C1\u0644\u06D2 \u06C1\u06CC \u0679\u06BE\u06CC\u06A9 \u06C1\u0648 \u0686\u06A9\u0627 \u06C1\u06D2\u060C \u06CC\u0627 \u0627\u0628 \u0628\u06BE\u06CC \u0645\u0631\u0645\u062A \u062F\u0631\u06A9\u0627\u0631 \u06C1\u06D2\u061F`,
      romanUrdu: `Aap ne ${deptUpper} ke maslay ka zikr kiya. Kya wo pehle hi theek ho chuka hai, ya abhi bhi repair ki zaroorat hai?`
    },
    options: [
      {
        value: "already_resolved",
        label: {
          en: "Already resolved / repaired; no current action needed",
          ur: "\u067E\u06C1\u0644\u06D2 \u06C1\u06CC \u062D\u0644/\u0645\u0631\u0645\u062A \u06C1\u0648 \u0686\u06A9\u0627 \u06C1\u06D2\u061B \u0627\u0628 \u0645\u0632\u06CC\u062F \u06A9\u0627\u0631\u0631\u0648\u0627\u0626\u06CC \u06A9\u06CC \u0636\u0631\u0648\u0631\u062A \u0646\u06C1\u06CC\u06BA",
          romanUrdu: "Pehle hi theek ho chuka hai; ab action ki zaroorat nahi"
        }
      },
      {
        value: "still_unresolved",
        label: {
          en: "Still unresolved; active department repair is needed",
          ur: "\u0627\u0628 \u0628\u06BE\u06CC \u062E\u0631\u0627\u0628 \u06C1\u06D2\u061B \u0645\u062D\u06A9\u0645\u06C1 \u06A9\u06CC \u0645\u0631\u0645\u062A \u062F\u0631\u06A9\u0627\u0631 \u06C1\u06D2",
          romanUrdu: "Abhi bhi kharab hai; active repair ki zaroorat hai"
        }
      },
      {
        value: "unsure",
        label: {
          en: "I am not sure",
          ur: "\u0645\u062C\u06BE\u06D2 \u06CC\u0642\u06CC\u0646 \u0646\u06C1\u06CC\u06BA",
          romanUrdu: "Mujhe yaqeen nahi"
        }
      }
    ]
  };
}
function ambiguousWaterPower(text, prediction) {
  if (!prediction.ruleSelectedDepartments?.includes("kelectric") && !prediction.departments.includes("kelectric")) {
    return false;
  }
  const normalized = normalizeRomanUrduText(text);
  const symptom = /\b(?:pani|water)\s+(?:bhi\s+)?(?:nahi\s+aa\s+rah[ai]|band\s+hai|gayab\s+hai)\b/i;
  if (!symptom.test(normalized)) return false;
  const independent = /\b(?:pani\s+ki\s+(?:pipe|pipeline|line)|water\s+(?:pipe|pipeline|main)|gutter|sewer|sewage|manhole)\b/i;
  const separate = /\b(?:alag\s+se|doosra\s+masla|doosri\s+gali\s+mein)\s+(?:pani|water)\b/i;
  const clearCause = /\b(?:bijli|light|power)\b[^.!?;]{0,90}\b(?:wajah\s+se|jis\s+se)\b[^.!?;]{0,60}\b(?:motor|pump)\b/i;
  return !independent.test(normalized) && !separate.test(normalized) && !clearCause.test(normalized);
}
function ambiguousLandmarkAsset(prediction) {
  for (const cand of prediction.issueCandidates) {
    if (cand.department && (cand.mention_type === "spatial_landmark" || cand.is_contextual_landmark) && !prediction.departments.includes(cand.department)) {
      if (/\b(?:safe|bilkul\s+safe)\b/i.test(cand.normalized_text || cand.span_text)) {
        continue;
      }
      return cand.department;
    }
  }
  return null;
}
function ambiguousResolvedHistorical(prediction) {
  for (const cand of prediction.issueCandidates) {
    if (cand.department && cand.is_historical_or_resolved && !prediction.departments.includes(cand.department)) {
      return cand.department;
    }
  }
  return null;
}
function ambiguousIncompleteSecondary(text, prediction) {
  if (prediction.reviewReason === "INCOMPLETE_SECONDARY_ISSUE") return true;
  const normalized = normalizeRomanUrduText(text);
  return /\b(?:aur\s+alag(?:\s+se)?|alag\s+se|doosra\s+masla(?:\s+ye\s+hai\s+ke)?|is\s+ke\s+ilawa|lekin|magar)\W*$/i.test(
    normalized
  );
}
function assessComplaintDraft(text, artifact) {
  if (!text.trim()) return { state: "invalid", reason: "EMPTY" };
  if (words(text) > MAX_WORDS) return { state: "invalid", reason: "WORD_LIMIT" };
  const prediction = classifyV11RelationAware(text, artifact);
  if (prediction.reviewReason === "OUT_OF_SCOPE") {
    return { state: "review", reason: "OUT_OF_SCOPE", prediction };
  }
  if (ambiguousWaterPower(text, prediction)) {
    return { state: "ask", question: WATER_POWER, prediction };
  }
  if (ambiguousIncompleteSecondary(text, prediction)) {
    return { state: "ask", question: INCOMPLETE_SECONDARY, prediction };
  }
  const landmarkDept = ambiguousLandmarkAsset(prediction);
  if (landmarkDept) {
    return { state: "ask", question: buildLandmarkQuestion(landmarkDept), prediction };
  }
  const historicalDept = ambiguousResolvedHistorical(prediction);
  if (historicalDept) {
    return { state: "ask", question: buildHistoricalQuestion(historicalDept), prediction };
  }
  if (prediction.departments.length === 0 && prediction.needsReview) {
    return { state: "ask", question: DESCRIBE_ISSUE, prediction };
  }
  if (prediction.needsReview) {
    return { state: "review", reason: prediction.reviewReason || "UNCERTAIN_DEFECT", prediction };
  }
  return { state: "ready", departments: [...prediction.departments], prediction };
}

// research/scar/comparison/archive/supabase/functions/_shared/v11-engine.ts
var DOMAIN_EVIDENCE2 = {
  kmc: {
    assets: [
      /\bsarak\b/i,
      /\bsadak\b/i,
      /\broad\b/i,
      /\bfootpath\b/i,
      /\bfoot\s*path\b/i,
      /\bstreet\s*lights?\b/i,
      /\bbatti\b/i,
      /\bbattiyan\b/i,
      /\bchauraha\b/i,
      /\bchowk\b/i,
      /\bbridge\b/i,
      /\bpul\b/i,
      /\bunderpass\b/i,
      /\btiles\b/i,
      /\basphalt\b/i,
      /\bpavement\b/i,
      /\bnaali\b/i,
      /\bnaala\b/i,
      /\bnullah\b/i,
      /\bstormwater(?:\s*drain)?\b/i,
      /\bdrainage\s*nala\b/i,
      /\bdrainage\b/i,
      /\bbarish\s*ka\s*paani\b/i,
      /\bflyover\b/i,
      /\bdivider\b/i,
      /\bpedestrian\s*bridge\b/i,
      /\bfootbridge\b/i,
      /\bbarsati\s*nala\b/i,
      /\bbarasati\s*nala\b/i
    ],
    defects: [
      /\btoot\b/i,
      /\btooti\b/i,
      /\btoota\b/i,
      /\bgaddha\b/i,
      /\bgaddhay\b/i,
      /\bgaddhe\b/i,
      /\bgaddhon\b/i,
      /\bkhadda\b/i,
      /\bkhadday\b/i,
      /\bkhaddhon\b/i,
      /\bpothole\b/i,
      /\bpotholes\b/i,
      /\bdhans\b/i,
      /\bkharab\b/i,
      /\bdamage\b/i,
      /\bdamaged\b/i,
      /\brepair\b/i,
      /\brebuild\b/i,
      /\bbana(?:o|ein)\b/i,
      /\bandhera\b/i,
      /\bencroachment\b/i,
      /\bqabza\b/i,
      /\bpatharay\b/i,
      /\bgaariyan\s*lagti\b/i,
      /\bgehra\b/i,
      /\bdarya\b/i,
      /\bubal\s*kar\s*road\b/i,
      /\bandhera\s*rehta\b/i,
      /\bbattiyan\s*kharab\b/i,
      /\bband\s*pari\b/i,
      /\bband\s*hain\b/i,
      /\bpaani\s*khara\b/i,
      /\bdo\s*foot\s*paani\b/i,
      /\bdrainage\s*nala\s*kaam\s*nahi\s*kar\s*raha\b/i,
      /\bkaam\s*nahi\s*kar\s*raha\b/i,
      /\bdhakkan\s*(?:gayab|chori|missing)?\b/i,
      /\bexpansion\s*joint\b/i,
      /\bspeed\s*breaker\b/i,
      /\bdivider\b/i,
      /\bblock\s*para\b/i,
      /\bbarsati\s*nala\b/i,
      /\bnala\s*(?:choke|kachray)\b/i,
      /\bsariya\s*nikal\b/i,
      /\bbarish\b[^.!?;]{0,100}\bpani\s*khara\b/i
    ],
    denials: [
      /\bsarak\s+(?:bilkul\s+)?theek\b/i,
      /\broad\s+(?:toot|tooti)\s+(?:hui\s+)?na?h?i\b/i,
      /\bsarak\s+(?:toot|tooti)\s+(?:hui\s+)?na?h?i\b/i,
      /\bfootpath\s+kharab\s+(?:hua\s+)?na?h?i\b/i,
      /\b(?:road|sadak|sarak|street|gali|pothole|street\s*lights?)\s*(?:ka|ki|ke|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i,
      /\broad\s*(?:theek|sahi)\s*hai\b/i,
      /\b(?:sarak|road)\s+(?:ka\s+masla\s+)?(?:theek|hal|solve)\s+ho\s+gay[ai]\b/i,
      /\broad\s+repair\s+ho\s+chuki\s+hai\b/i
    ]
  },
  kwsc: {
    assets: [
      /\bpani\b/i,
      /\bpaani\b/i,
      /\bwater\b/i,
      /\bsewer\b/i,
      /\bsewerage\b/i,
      /\bgutter\b/i,
      /\bmanhole\b/i,
      /\bwater\s*main\b/i,
      /\bwater\s*(?:pipe|pipeline|supply)\b/i,
      /\bsarkari\s*pani\b/i,
      /\bpublic\s*(?:water|pani|pipe|pipeline)\b/i,
      /\bpipe\b/i,
      /\bpipeline\b/i,
      /\bwater\s*board\b/i,
      /\bkwsc\b/i,
      /\bkw&sc\b/i,
      /\bdrinking\s*water\b/i,
      /\btap\b/i,
      /\bsewage\b/i,
      /\btanki\b/i,
      /\btankee\b/i,
      /\bsewer\s*line\b/i,
      /\bwater\s*supply\s*line\b/i,
      /\bwater\s*pipeline\b/i,
      /\bdrinking\s*water\s*line\b/i,
      /\bseptic\s*tank\b/i
    ],
    defects: [
      /\bleak\b/i,
      /\bleakage\b/i,
      /\bphat\b/i,
      /\bphati\b/i,
      /\bphatne\b/i,
      /\bburst\b/i,
      /\boverflow\b/i,
      /\bubalta\b/i,
      /\bubal\b/i,
      /\btalaab\b/i,
      /\bcover\s*missing\b/i,
      /\blid\b/i,
      /\bsookhi\b/i,
      /\bpressure\s*(?:intihai|bohot|bht|nihayat|bohat)?\s*kam\b/i,
      /\bpressure\s*(?:na\s*hone|zero)\b/i,
      /\bpani\s*(?:bilkul\s*|bhi\s*)?na?h?i\b/i,
      /\bpani\s*nahi\s*aa\s*raha\b/i,
      /\bwater\s*nahi\s*aa\s*raha\b/i,
      /\bsupply\s*(?:mukammal|bilkul|poori)?\s*band\b/i,
      /\bshortage\b/i,
      /\bchori\b/i,
      /\bband\s*hai\b/i,
      /\breplace\s*lid\b/i,
      /\bcovers?\s*missing\b/i,
      /\bcontaminated\b/i,
      /\btoxic\s*smell\b/i,
      /\btanki\s*nahi\s*bhar\b/i,
      /\bsewer\s*line\s*choke\b/i,
      /\bchoke\b/i,
      /\bsirf\s*hawa\s*aa\s*rahi\b/i,
      /\bganda\s*pani\b/i,
      /\bsewage\s*mix\b/i,
      /\bgutter\s+(?:ka\s+)?(?:ganda\s+)?pani\s+beh\s+raha\b/i,
      /\bdhakkan\s*(?:gayab|chori|missing)?\b/i,
      /\bmanhole\s*ka\s*dhakkan\b/i,
      /\bganda\s*(?:black\s*|kala\s*)?pa?ni\b/i,
      /\b(?:sewer|sewage)\s*(?:ka\s*.*?)?mix\b/i,
      /\bmix\s*(?:ho\s*kar\s*)?aa\s*raha\b/i,
      /\bbadboo(?:dar)?\s*pa?ni\b/i,
      /\bbadboo\s*phail\b/i,
      /\bsewerage\s*line\s*collapse\b/i,
      /\bline\s*collapse\b/i,
      /\bback\s*maar\b/i,
      /\bback\s*flow\b/i
    ],
    denials: [
      /\bye\s+pani\s+ka\s+masla\s+na?h?i\b/i,
      /\bpani\s+ka\s+koi\s+masla\s+nahi\b/i,
      /\bwater\s+ka\s+masla\s+nahi\b/i,
      /\bpani\s+ka\s+masla\s+(?:solve|hal|theek)\s*ho\s*gaya\b/i,
      /\b(?:pani|water|sewer|sewage|gut?tar)\s*(?:ka|ki|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i,
      /\bpehle\s*(?:pani|water)\s*(?:ka\s+)?(?:masla|issue)\s*tha\s*lekin\s*ab\s*(?:theek|hal)\b/i,
      /\bpani\s*(?:ka\s*)?(?:koi\s*)?issue\s*nahi\b/i,
      /\bpani\s*theek\s*hai\b/i,
      /\bpani\s*(?:theek|saaf|sahi)\s*hai\b/i
    ]
  },
  kelectric: {
    assets: [
      /\bbijli\b/i,
      /\blight\b/i,
      /\bcurrent\b/i,
      /\bfeeder\b/i,
      /\btransformer\b/i,
      /\btaar\b/i,
      /\bwire\b/i,
      /\bpole\b/i,
      /\bkhamba\b/i,
      /\bvoltage\b/i,
      /\bpower\b/i,
      /\bk-?electric\b/i,
      /\b11kv\b/i,
      /\bjumper\b/i,
      /\bcutout\b/i,
      /\bfuse\b/i,
      /\belectricity\s*pole\b/i,
      /\bphase\b/i,
      /\bphases\b/i,
      /\bload\s*shedding\b/i
    ],
    defects: [
      /\bload\s*shedding\b/i,
      /\bspark\b/i,
      /\bsparking\b/i,
      /\bblast\b/i,
      /\bshort\s*circuit\b/i,
      /\btrip\b/i,
      /\blatak\b/i,
      /\bhanging\b/i,
      /\bjhatkay\b/i,
      /\bbijli\s*nahi\s*aa\s*rahi\b/i,
      /\blight\s*nahi\s*aa\s*rahi\b/i,
      /\bbijli\s*nahi\b/i,
      /\blight\s*nahi\b/i,
      /\bcurrent\s*nahi\s*(?:aa\s*raha|hai)?\b/i,
      /\blight\s*gayi\b/i,
      /\blight\s*chali\s*gayi\b/i,
      /\bbijli\s*chali\s*gayi\b/i,
      /\bbijli\s*gayi\b/i,
      /\blight\s*band\b/i,
      /\bbijli\s*band\b/i,
      /\bbijli\s*gayab\b/i,
      /\blight\s*gayab\b/i,
      /\bfeeder\s*band\b/i,
      /\bfeeder\s*fault\b/i,
      /\bfeeder\s*down\b/i,
      /\bbar\s*bar\s*(?:light|bijli)?\s*ja\s*ra?h?i\b/i,
      /\btransformer\s*(?:ka\s*)?(?:blast|jal\s*gaya|phat\s*gaya|kharab|fault)\b/i,
      /\bfeeder\s*(?:ka\s*)?(?:fault|band)\b/i,
      /\bpower\s*outage\b/i,
      /\bpower\s*cut\b/i,
      /\bband\s*hai\b/i,
      /\bpower\s*supply\s*cut\s*off\b/i,
      /\bzero\s*voltage\b/i,
      /\blow\s*voltage\b/i,
      /\bsingle\s*phase\b/i,
      /\bburnt\b/i,
      /\bsnapping\b/i,
      /\bphase\s+\d+\s+(?:gayab|band|missing|down|trip|fault)\b/i,
      /\bcorroded\b/i,
      /\bmight\s*collapse\b/i,
      /\b(?:2|do)?\s*phase\s*gayab\b/i,
      /\bdim\s*light\b/i,
      /\bvoltage\s*(?:drop|fluctuation|low|kam|up\s*down|bohat\s*zyada\s*low|nahi\s*aa\s*raha|nahi\s*hai|ka\s*masla)\b/i,
      /\bfeeder\s*trip\b/i,
      /\btoot\s*(?:kar\s*)?(?:zameen\s*par\s*)?(?:gir|giri)\b/i,
      /\b(?:taar|wire|pole|khamb[ae])\s*(?:bhi\s*)?toot(?:i|a|ay|e)?\b/i,
      /\b(?:pole|khamb[ae]|transformer|taar|wire)\s+(?:gir|tedha|jhuk|tilted|girne)\b/i,
      /\bgir\s*raha\b/i,
      /\bnangi\s*taar\b/i,
      /\bappliances\s*jalne\b/i,
      /\bbijli\s*ki\s*wajah\s*se\b/i,
      /\blight\s*ki\s*wajah\s*se\b/i
    ],
    denials: [
      /\bpole\s+kharab\s+nahi\b/i,
      /\bbijli\s+ka\s+masla\s+nahi\b/i,
      /\blight\s+theek\s+hai\b/i,
      /\bbijli\s+ka\s+masla\s+(?:solve|hal|theek)\s*ho\s*gaya\b/i,
      /\b(?:bijli|light|current|electricity|voltage|load\s*shedding|transformer|wire|taar)\s*(?:ka|ki|ke|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i,
      /\bbijli\s*(?:theek|aa\s*rahi)\s*hai\b/i
    ]
  },
  ssgc: {
    assets: [
      /\bgas\b/i,
      /\bsui\s*gas\b/i,
      /\bgas\s*pipe\b/i,
      /\bgas\s*pipeline\b/i,
      /\bgas\s*line\b/i,
      /\bgas\s*mains\b/i,
      /\bgas\s*meter\b/i,
      /\bchulha\b/i,
      /\bflame\b/i,
      /\bssgc\b/i,
      /\bregulator\b/i,
      /\bdiaphragm\b/i,
      /\bnatural\s*gas\b/i
    ],
    defects: [
      /\bboo\b/i,
      /\bsmell\b/i,
      /\bhiss\b/i,
      /\bleak\b/i,
      /\bleakage\b/i,
      /\bphat\b/i,
      /\bphati\b/i,
      /\bphatne\b/i,
      /\bgas\s*(?:bilkul\s*|bhi\s*)?na?h?i\b/i,
      /\bgas\s*band\b/i,
      /\bgas\s*gayab\b/i,
      /\bpressure\b/i,
      /\bchulha\s*nahi\s*jal\b/i,
      /\bflame\s*nahi\b/i,
      /\baag\s*lagne\b/i,
      /\bdhamaka\b/i,
      /\bburst\b/i,
      /\bkam\s*aa\s*raha\b/i,
      /\bruptured\b/i,
      /\bwhistling\b/i,
      /\bblowing\s*out\b/i,
      /\bchulha\s*band\b/i,
      /\bnahi\s*aa\s*rahi\b/i,
      /\bsupply\s*(?:mukammal|bilkul|poori)?\s*band\b/i,
      /\bgas\s*(?:na\s*hone|gayab)\b/i,
      /\bkhana\s*banana\s*namumkin\b/i,
      /\btez\s*boo\b/i,
      /\bcylinder\s*lana\s*parh\b/i,
      /\bescape\b/i,
      /\bgas\s*escape\b/i,
      /\bmachis\b/i,
      /\bflame\s+(?:bilkul\s+)?(?:peel[ae]y?|yellow|low|kam|weak)\b/i
    ],
    denials: [
      /\bgas\s+ka\s+koi\s+issue\s+nahi\b/i,
      /\bye\s+gas\s+ka\s+masla\s+na?h?i\b/i,
      /\bgas\s+leak\s+nahi\s+hai\b/i,
      /\bgas\s+theek\s+hai\b/i,
      /\bgas\s+(?:theek\s+ho\s+gayi|ka\s+masla\s+(?:solve|hal|theek)\s*ho\s*gaya)\b/i,
      /\b(?:gas|suigas|cylinder|pipeline)\s*(?:ka|ki|ke|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i,
      /\bgas\s*(?:theek|aa\s*rahi)\s*hai\b/i,
      /\bgas\s+(?:ki\s+)?supply\s+(?:bilkul\s+)?(?:theek|sahi)\s+hai\b/i
    ]
  },
  sswmb: {
    assets: [
      /\bkachra\b/i,
      /\bkachray\b/i,
      /\bkura\b/i,
      /\btrash\b/i,
      /\bgarbage\b/i,
      /\bdustbin\b/i,
      /\bdustbins\b/i,
      /\bbin\b/i,
      /\bbins\b/i,
      /\bdhabay\b/i,
      /\bdead\s*animal\b/i,
      /\bkachra\s*kundi\b/i,
      /\bsswmb\b/i,
      /\bwaste\b/i,
      /\bdumpster\b/i,
      /\bmurda\s*janwar\b/i,
      /\blaash\b/i,
      /\bcarcass\b/i,
      /\billegal\s*(?:garbage\s*)?dump\b/i,
      /\bdump\b/i,
      /\bgarbage\s*dump\b/i,
      /\bdumping\s*site\b/i
    ],
    defects: [
      /\bnahi\s*uth(?:a|aya|ti|te)?\b/i,
      /\bnahi\s*uthta\b/i,
      /\buthta\s*nahi\b/i,
      /\buthaya\s*nahi\b/i,
      /\bpara\s*hai\b/i,
      /\bpara\s*hua\b/i,
      /\bpari\s*hai\b/i,
      /\bparay\s*hain\b/i,
      /\bpare\s*hain\b/i,
      /\bparha\s*hai\b/i,
      /\bparhi\s*hai\b/i,
      /\bdher\b/i,
      /\boverflow\b/i,
      /\bbikhra\b/i,
      /\bgir\s*raha\b/i,
      /\bbadbu\b/i,
      /\bbadboo\b/i,
      /\bbad-?boo\b/i,
      /\bmachar\b/i,
      /\bstolen\b/i,
      /\bmissing\b/i,
      /\bdisinfect\b/i,
      /\baccumulation\b/i,
      /\bjama\b/i,
      /\brefusing\s*to\s*enter\b/i,
      /\bclogging\b/i,
      /\brotting\s*odor\b/i,
      /\bclean\s*bin\b/i,
      /\bgari\s*nahi\s*aa?i\b/i,
      /\bgaari\s*nahi\s*aa?i\b/i,
      /\bdump\s*ban\s*chuka\b/i,
      /\bkutte\s*nooch\b/i,
      /\bsaans\s*lena\s*mushkil\b/i,
      /\baag\s*laga\b/i,
      /\bdhuwan\b/i,
      /\btaffun\b/i,
      /\bsafai\s*(?:bilkul\s*|bhi\s*)?na?h?i\b/i,
      /\billegal\s+(?:(?:garbage|waste|trash)\s+)?dump(?:ing)?\b/i,
      /\b(?:garbage|waste|trash)\s+dump(?:ing)?\s+(?:is\s+)?illegal\b/i
    ],
    denials: [
      /\bkachra\s+(?:bilkul\s+)?theek\s+se\s+uth\s+gaya\b/i,
      /\bkachray\s+ka\s+masla\s+nahi\b/i,
      /\b(?:kachra|garbage|safai|waste|trash|kunda)\s*(?:ka|ki|ke|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i,
      /\bsafai\s*(?:theek|ho\s*chuki)\s*hai\b/i
    ]
  },
  sbca: {
    assets: [
      /\bbuilding\b/i,
      /\bimarat\b/i,
      /\bfloor\b/i,
      /\bfloors\b/i,
      /\bchajja\b/i,
      /\bbalcony\b/i,
      /\bpillar\b/i,
      /\bpillars\b/i,
      /\bwall\b/i,
      /\bdeewar\b/i,
      /\bfoundation\b/i,
      /\bfoundations\b/i,
      /\bbasement\b/i,
      /\bexcavation\b/i,
      /\bplot\b/i,
      /\bdukan\b/i,
      /\bcommercial\b/i,
      /\bcos\b/i,
      /\bcompulsory\s*open\s*space\b/i,
      /\bsbca\b/i,
      /\bconstruction\b/i,
      /\bpremises\b/i,
      /\bbungalow\b/i,
      /\bopen\s*space\b/i,
      /\bcos\s*par\b/i,
      /\bunsafe\s*building\b/i,
      /\b(?:chhat|chhajja|godam|warehouse|shops?|rooms?|lanter|plazas?|manzil)\b/i
    ],
    defects: [
      /\billegal\b/i,
      /\bgheir\s*qanooni\b/i,
      /\bbina\s*permit\b/i,
      /\bbina\s*noc\b/i,
      /\bextra\s*floor\b/i,
      /\bcrack\b/i,
      /\bcracks\b/i,
      /\bdarar\b/i,
      /\bdaraar\b/i,
      /\bcollapse\b/i,
      /\bgirne\s*ka\s*khatra\b/i,
      /\bbowing\b/i,
      /\bdilapidated\b/i,
      /\bwithout\s*shoring\b/i,
      /\bseal\s*shuda\b/i,
      /\bcode\s*violation\b/i,
      /\bviolation\b/i,
      /\bevacuation\b/i,
      /\baccess\s*block\b/i,
      /\bstop-work\b/i,
      /\bseal\s*the\s*premises\b/i,
      /\bschool\b/i,
      /\bhospital\b/i,
      /\bkhasta\s*haal\b/i,
      /\bgirne\s*wali\b/i,
      /\bsealing\s*order\b/i,
      /\bdobara\s*illegal\s*kaam\b/i,
      /\bdemolition\s*vibration\b/i,
      /\bkhatarnak\s*dara?ar\b/i,
      /\bunsafe\b/i,
      /\bghair\s*qanooni\b/i,
      /\bbaghair\s+shoring\b/i,
      /\bset[- ]back\s+(?:rules\s+)?violat\w*\b/i
    ],
    denials: [
      /\bbuilding\s+theek\s+hai\b/i,
      /\billegal\s+kaam\s+nahi\b/i,
      /\b(?:illegal\s*construction|builder|manzila|dhamaka|demolition)\s*(?:ka|ki|ke|mein)?\s*(?:koi\s+)?(?:masla|issue|problem|kharabi)\s*na?h?i\b/i
    ]
  }
};
var RECIPIENT_PATTERNS2 = [
  [/\bk-?electric\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "kelectric"],
  [/\bkmc\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "kmc"],
  [/\b(?:kw&?sc|water\s*board)\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "kwsc"],
  [/\bssgc\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "ssgc"],
  [/\bsswmb\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "sswmb"],
  [/\bsbca\s*(?:walon|staff|team|ko)?\s*(?:bhi\s*)?(?:bataya|kaha|letter|complaint|ittila)\b/i, "sbca"],
  [/\bletter\s+likha\s+tha\b/i, "any"]
];
var CONSEQUENCE_INDICATORS2 = [
  /\bjis\s*(?:ki\s*)?wajah\s*se\b/i,
  /\bus\s*(?:ki\s*)?wajah\s*se\b/i,
  /\bis\s*liye\b/i,
  /\bis\s*wajah\s*se\b/i,
  /\bhone\s*se\b/i,
  /\bpedestrian\s*access\s*block\b/i
];
var VAGUE_PATTERNS2 = [
  /\bajeeb\s*masla\s*hai\b/i,
  /\bkoi\s*dekh\s*le\b/i,
  /\byahan\s*koi\s*masla\s*hai\b/i,
  /\bbohot\s*masla\s*hai\b/i,
  /\bhalaat\s*bohot\s*kharab\b/i
];
var OUT_OF_SCOPE_PATTERNS2 = [
  /\bpadosi\s*ghar\s*ke\s*andar\b/i,
  /\bghar\s*ke\s*andar\s*mujhe\s*pareshan\b/i,
  /\bfamily\s*dispute\b/i,
  /\bshauhar\s*biwi\b/i,
  /\b(?:makan\s*malik|kiraya|rent\s*barha|ghar\s*khali|tenant|landlord|bina\s*notice\s*rent)\b/i,
  /\b(?:cyber\s*crime|fraud\s*caller|atm\s*se\s*paise|paise\s*deduct|bank\s*account)\b/i,
  /\b(?:traffic\s*police|challan\s*kaat|mobile\s*cheen|snatching|dacoity|wardatein)\b/i,
  /\b(?:mobile|phone|wallet|bike|motorcycle|gaari|car|paise|paisa)\s+(?:ki\s+|ka\s+)?chori\b/i,
  /\b(?:school\s*management|fees\s*barha|private\s*school\s*fees)\b/i,
  /\b(?:padosi\s*ke\s*kuttay|kutte\s*ne\s*kaat)\b/i
];
function hasIndependentWaterFault2(text) {
  return /\b(sewer|gutter|sookhi|supply\s*band)\b/i.test(text) || /\b(?:pipe|pipeline|water\s*main|water\s*line|pani\s*ki\s*line)\b/i.test(text) && /\b(?:leak|leakage|phat|phati|burst|choke|contaminated)\b/i.test(text);
}
var LOCATION_INDICATORS2 = [
  /\b(gali\s*(?:number|no)?\s*\d+|block\s*\d+|sector\s*\d+|phase\s*\d+|street\s*\d+)\b/i,
  /\b(clifton|saddar|nazimabad|korangi|baldia|jauhar|gulshan|north\s*karachi|site|lyari|malir|fb\s*area|liaquatabad)\b/i,
  /\b(chowrangi|chowk|road\s*number|market|bridge|mor|stop|plaza)\b/i
];
var HISTORICAL_RESOLVED_PATTERNS2 = [
  /\b(?:theek|hal|solve)\s*(?:ho\s*gay[ai]|ho\s*chuki|ho\s*chuka)\b/i,
  /\bpehle\s+.*?\s+(?:tha|thi)\s+lekin\s+ab\s+theek\b/i,
  /\bpehle\b[^.?!;]{0,50}\b(?:tha|thi)\b/i,
  /\bpehle\s+toot\w*\s+(?:hui\s+)?thi\b/i,
  /\brepair\s+ho\s+chuki\b/i,
  /\bsafai\s+ho\s+chuki\b/i,
  /\buth\s+gaya\b/i,
  /\bmasla\s+theek\s+ho\s+gaya\b/i
];
function normalizeRomanUrduText2(text) {
  let t = (text || "").toLowerCase();
  t = t.replace(/\b(bijli|bijlee|bjl|gas|gass|pani|paani|pni)(nahi|nhi|nai)(a{1,2}(?:rahi|rhi|raha|rha))\b/g, "$1 nahi $3");
  t = t.replace(/\b(pani|paani|pni|bijli|gas)(aaraha|aarahi|aarha|aarhi)\b/g, "$1 $2");
  t = t.replace(/\b(road|sarak|sadak|gutter|pipeline|transformer|building|imarat)(kharab|khrab|toot|choke|leak)\b/g, "$1 $2");
  t = t.replace(/\bdistributionline\b/g, "distribution line");
  t = t.replace(/\b(bijli|gas|pani|paani|kachra)(nahi|nhi|nai)(?:\b)/g, "$1 nahi");
  t = t.replace(/\bgas{3,}\b/g, "gas").replace(/\bpa{2,}ni{2,}\b/g, "pani").replace(/\bbi{2,}jli{1,}\b/g, "bijli").replace(/\bkachra{3,}\b/g, "kachra");
  t = t.replace(/\b(se|ke|ki|ka|aur|yahan|mein|bhi)(gas|gass|pani|paani|bijli|road|sarak|gutter|kachra|transformer|basement|building|imarat|supply|barsati|waste|pipe|pipeline|line|dhakkan|khamba|pole|chulha)\b/g, "$1 $2");
  t = t.replace(/\b(gas|gass|pani|paani|bijli|road|sarak|gutter|kachra|transformer|basement|building|imarat|supply|flame|pipe|pipeline|line|wire|taar|pole|chulha)(par|ke|ki|ka|mein|band|gayab|leak|leek|burst|phat|phati|toot|tooti|choke|kharab)\b/g, "$1 $2");
  t = t.replace(/\b(aur|sath)(sath|hi)\b/g, "$1 $2");
  t = t.replace(/\b(aik)(sath)\b/g, "$1 $2");
  t = t.replace(/\b(do|teen|chaar)(baray|alag|maslon|maslay)\b/g, "$1 $2");
  t = t.replace(/\b(hai|hain|tha|thi)(aur|lekin|magar)\b/g, "$1 $2");
  t = t.replace(/\b(ho|nahi)(rahi|raha|rahe|chal|jal)\b/g, "$1 $2");
  t = t.replace(/\b(theek|kharab|gayab|missing|gaya|gayi|gaddha|khadda|toot|toota|tooti|choke|burst|leak)(hai|hain|tha|thi)\b/g, "$1 $2");
  t = t.replace(/\bgass\b/g, "gas");
  t = t.replace(/\b(?:transfamer|trnsfrmr)\b/g, "transformer");
  t = t.replace(/\bsadak\b/g, "sarak");
  t = t.replace(/\bubhal\b/g, "ubal");
  t = t.replace(/\bubhalta\b/g, "ubalta");
  t = t.replace(/\b(nhi|nai|naheen|nhn)\b/g, "nahi");
  t = t.replace(/\b(aarhi|arhi|aarahi|arahi)\b/g, "aa rahi");
  t = t.replace(/\b(aarha|arha|aaraha|araha)\b/g, "aa raha");
  t = t.replace(/\b(waja|vajha|vaja)\b/g, "wajah");
  t = t.replace(/\b(boht|bht|bohat|bhat)\b/g, "bohot");
  t = t.replace(/\b(choolha|chula|chulh+a)\b/g, "chulha");
  t = t.replace(/\b(gadda|gadha)\b/g, "gaddha");
  t = t.replace(/\b(khrab|xrab|khara+b)\b/g, "kharab");
  t = t.replace(/\b(too+t|tooti|toota)\b/g, "toot");
  t = t.replace(/\b(phat+a|phati|phtti)\b/g, "phat");
  t = t.replace(/\b(leee+k|leek)\b/g, "leak");
  t = t.replace(/\b(dhamak+a|dhmaka)\b/g, "dhamaka");
  t = t.replace(/\b(dara+r|dararein|draren)\b/g, "daraar");
  t = t.replace(/\b(dumper|damper)\b/g, "dumper");
  t = t.replace(/\b(sweeper|swpr)\b/g, "sweeper");
  t = t.replace(/\b(voltage|voltg)\b/g, "voltage");
  t = t.replace(/\b(hy|\bh\b)\b/g, "hai");
  t = t.replace(/\b(rhi|rhin)\b/g, "rahi");
  t = t.replace(/\b(rha|rhe|rhay)\b/g, "rahe");
  t = t.replace(/\b(zada|zyadh)\b/g, "zyada");
  t = t.replace(/\b(hoi\s*v|hoi\s*hai|ho\s*gae|ho\s*gai)\b/g, "hui hai");
  t = t.replace(/\b(gy|gai)\b/g, "gayi");
  t = t.replace(/\bkrdo\b/g, "karo");
  t = t.replace(/\b(badbu|bad-?boo)\b/g, "badboo");
  t = t.replace(/\bbhee\b/g, "bhi");
  t = t.replace(/\bpaani\b/g, "pani");
  t = t.replace(/\b(pni|paney)\b/g, "pani");
  t = t.replace(/\b(bjl|bijlee)\b/g, "bijli");
  t = t.replace(/\b(srk|sark)\b/g, "sarak");
  return t;
}
var LANDMARK_NOUNS2 = {
  kelectric: "transformer|transfamer|khamb(?:a|ay|e)|pole|feeder|electricity pole",
  kwsc: "water pump|water tank|water pipe|water board|pani ki tanki|sewer|gutter|manhole",
  ssgc: "gas meter|gas pipeline|gas pipe|gas line|gas regulator",
  kmc: "road|sarak|bridge|pul|flyover|footpath",
  sswmb: "garbage dump|dustbin|kachra kundi|dumpster",
  sbca: "building|imarat|construction site|plaza"
};
var SPATIAL_TAIL2 = "ke\\s+(?:bilkul\\s+)?(?:paas|qareeb|samne|samnay|barabar|peeche|peechay|kinare|kinaray|agay|ooper|neechay)(?:\\s+(?:mein|me|par))?";
var LANDMARK_MASKS2 = Object.fromEntries(Object.entries(LANDMARK_NOUNS2).map(([dept, asset]) => [
  dept,
  new RegExp(`\\b(?:(?:k-?electric|kwsc|ssgc|sswmb|sbca|kmc)\\s+ke\\s+)?(?:${asset})(?:\\s+aur\\s+(?:${asset}))*\\s+${SPATIAL_TAIL2}\\b`, "g")
]));
var COORDINATED_LANDMARK_TAIL2 = new RegExp(`^(?:${Object.values(LANDMARK_NOUNS2).join("|")})\\s+${SPATIAL_TAIL2}\\b`, "i");
function domainEvidenceText2(normalized, dept) {
  let evidence = normalized.replace(
    /\b(?:k-?electric|kmc|kw&?sc|water\s*board|ssgc|sswmb|sbca)\s+(?:(?:walon|staff|team|ko)\s+)*(?:bhi\s+)?(?:dekhein|dekhen|dekhain|sunein|sunain|bataya|kaha|ittila|letter\s+likha)\b/g,
    " "
  );
  const landmarkMask = LANDMARK_MASKS2[dept];
  if (landmarkMask) evidence = evidence.replace(landmarkMask, (match, offset, source) => {
    const tail = source.slice(offset + match.length).trimStart();
    return /^(?:sparks?|sparking|leak|leakage|phat|burst|toot|gaddh[ae]|potholes?|blast|current|aag\s+laga)\b/i.test(tail) ? match : " ";
  });
  if (dept === "kelectric") {
    evidence = evidence.replace(/\bphase\s+\d+\b(?!\s*(?:gayab|band|missing|down|trip|fault|nahi\s+aa))/g, " ");
  } else if (dept === "kwsc") {
    evidence = evidence.replace(/\bwater\s+pump\s+chowrangi\b/g, " ").replace(/\bgas\s+(?:(?:ka|ki|ke)\s+)?(?:distribution\s+)?(?:pipeline|pipe|line|mains?)\s+(?:mein|me|main)\s+(?:pani|water)\b/g, " ").replace(/\bgas\s+(?:(?:ka|ki|ke)\s+)?(?:distribution\s+)?(?:pipeline|pipe|line|mains?)\b/g, " ");
    if (/\bbarish\b/i.test(evidence) && /\b(?:road|sarak|drainage|naali|naala|nala)\b/i.test(evidence)) {
      evidence = evidence.replace(/\bpani\s+khara\b/g, " ");
    }
  } else if (dept === "kmc") {
    evidence = evidence.replace(/\b(?:main\s+)?(?:road|sarak|bridge|pul|footpath)(?:\s+(?:number|no\.?|#)\s*\d+)?\s+(?:ke\s+(?:paas|qareeb)|par|mein|me)(?:\s+(?:par|mein|me))*\s+(?=(?:bijli|taar|wire|transformer|feeder|gas|(?:pani|water)\s+(?:ki\s+)?(?:pipe|pipeline|line|main|supply)|sewer|gutter|kachra|kachray|garbage|waste|building|imarat)\b)/g, " ");
    if (/\b(?:sewer|gutter|sewerage)\b/i.test(normalized) && !/\b(?:gaddh[ae]|khadd[ae]|toot|dhans|pothole)\b/i.test(normalized)) {
      evidence = evidence.replace(/\bdarya\b/g, " ");
    }
  }
  return evidence;
}
function segmentSpansWithOffsets2(text) {
  const raw = text;
  if (!raw.trim()) return [];
  const splitterRegex = /(?:,\s*(?:aur\s+(?:is\s+ke\s+)?sath\s+sath|sath\s+sath\s+(?:doosri\s+taraf|mazeed)?|mazeed\s+(?:yeh\s+ke|teesra|chotha)?|doosra\s+(?:bara\s+)?masla|teesra\s+(?:bara\s+)?(?:masla|nuqs|issue)|chotha\s+(?:bara\s+)?(?:masla|nuqs|azaab|issue)|aakhri\s+(?:masla|chotha\s+azaab|nuqs)|pados\s+wali\s+gali\s+mein|doosri\s+taraf|aur\s+alag\s+se|alag\s+se|is\s+ke\s+ilawa|is\s+ke\s+sath\s+sath|saath\s+mein)\b|\b(?:aur\s+(?:is\s+ke\s+)?sath\s+sath|sath\s+sath\s+(?:doosri\s+taraf|mazeed)?|mazeed\s+(?:yeh\s+ke|teesra|chotha)?|doosra\s+(?:bara\s+)?masla|teesra\s+(?:bara\s+)?(?:masla|nuqs|issue)|chotha\s+(?:bara\s+)?(?:masla|nuqs|azaab|issue)|aakhri\s+(?:masla|chotha\s+azaab|nuqs)|pados\s+wali\s+gali\s+mein|doosri\s+taraf|aur\s+alag\s+se|alag\s+se|is\s+ke\s+ilawa|is\s+ke\s+sath\s+sath|saath\s+mein|aur\s+saath\s+wali|lekin|magar|but|however|balke|balkay)\b|(?<!\d)\.(?!\d)\s*|[?!;]+\s*|\n+)/gi;
  const spans = [];
  let lastEnd = 0;
  let match;
  while ((match = splitterRegex.exec(raw)) !== null) {
    const start = match.index;
    const end = splitterRegex.lastIndex;
    if (start > lastEnd) {
      const chunk = raw.slice(lastEnd, start).trim();
      if (chunk) {
        spans.push([lastEnd, start, raw.slice(lastEnd, start)]);
      }
    }
    lastEnd = end;
  }
  if (lastEnd < raw.length) {
    const chunk = raw.slice(lastEnd).trim();
    if (chunk) {
      spans.push([lastEnd, raw.length, raw.slice(lastEnd)]);
    }
  }
  const refinedSpans = [];
  for (const [sStart, sEnd, sText] of spans) {
    const aurRegex = /\s+aur\s+/gi;
    const aurMatches = [];
    let am;
    while ((am = aurRegex.exec(sText)) !== null) {
      aurMatches.push([am.index, aurRegex.lastIndex]);
    }
    if (aurMatches.length === 0) {
      refinedSpans.push([sStart, sEnd, sText]);
      continue;
    }
    let subLast = 0;
    const subChunks = [];
    for (const [aStart, aEnd] of aurMatches) {
      const leftPart = sText.slice(subLast, aStart);
      const rightPart = sText.slice(aEnd);
      if (COORDINATED_LANDMARK_TAIL2.test(rightPart.trim())) continue;
      const leftDepts = quickDeptCheck2(leftPart);
      const rightDepts = quickDeptCheck2(rightPart);
      if (leftDepts.size > 0 && rightDepts.size > 0 && !areSetsEqual2(leftDepts, rightDepts)) {
        subChunks.push([sStart + subLast, sStart + aStart, leftPart]);
        subLast = aEnd;
      }
    }
    if (subLast < sText.length) {
      subChunks.push([sStart + subLast, sEnd, sText.slice(subLast)]);
    }
    if (subChunks.length > 0) {
      refinedSpans.push(...subChunks);
    } else {
      refinedSpans.push([sStart, sEnd, sText]);
    }
  }
  return refinedSpans.length > 0 ? refinedSpans : [[0, raw.length, raw]];
}
function quickDeptCheck2(clause) {
  const found = /* @__PURE__ */ new Set();
  const cNorm = normalizeRomanUrduText2(clause);
  if (/\b(gas|sui\s*gas|natural\s*gas)\b/i.test(cNorm)) {
    found.add("ssgc");
  }
  for (const [dept, lex] of Object.entries(DOMAIN_EVIDENCE2)) {
    if (dept === "kwsc" && /\b(gas|sui\s*gas)\b/i.test(cNorm) && !/\b(pani|water|sewer|gutter)\b/i.test(cNorm)) {
      continue;
    }
    const evidenceText = domainEvidenceText2(cNorm, dept);
    for (const pat of lex.assets) {
      if (pat.test(evidenceText)) {
        found.add(dept);
        break;
      }
    }
  }
  return found;
}
function areSetsEqual2(a, b) {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}
function analyzeComplaintRelationAware2(text, complaintId = "comp_test") {
  const sanitized = (text || "").trim();
  const normFull = normalizeRomanUrduText2(sanitized);
  const reasonTrace = [];
  for (const pat of OUT_OF_SCOPE_PATTERNS2) {
    if (pat.test(normFull)) {
      const candidate = {
        span_id: "iss_0",
        span_start: 0,
        span_end: sanitized.length,
        span_text: sanitized,
        normalized_text: normFull,
        asset: "private_dwelling",
        defect_evidence: ["padosi pareshan kar raha hai"],
        is_actionable: false,
        negation_scope: false,
        is_historical_or_resolved: false,
        is_contextual_landmark: false,
        causal_relationship: null,
        decision_rationale: "Citizen grievance concerns private dispute outside civic municipal jurisdiction",
        responsible_department_candidate: null,
        mention_type: "out_of_scope",
        confidence: 0,
        reason_codes: ["OUT_OF_SCOPE_PRIVATE_DISPUTE"]
      };
      return {
        complaint_id: complaintId,
        sanitized_text: sanitized,
        issue_candidates: [candidate],
        edges: [
          {
            source_id: "iss_0",
            target_id: "iss_0",
            relation_type: "UNCERTAIN",
            description: "Out of scope private complaint"
          }
        ],
        proposed_departments: [],
        needs_review: true,
        review_reason: "OUT_OF_SCOPE",
        missing_public_location: false,
        relation_summary: "UNCERTAIN",
        reason_trace: ["Citizen complaint concerns private dispute outside civic municipal jurisdiction"]
      };
    }
  }
  const isVague = VAGUE_PATTERNS2.some((pat) => pat.test(normFull));
  const hasAnyAsset = Object.values(DOMAIN_EVIDENCE2).some(
    (lex) => lex.assets.some((pat) => pat.test(normFull))
  );
  if (isVague && !hasAnyAsset) {
    const candidate = {
      span_id: "iss_0",
      span_start: 0,
      span_end: sanitized.length,
      span_text: sanitized,
      normalized_text: normFull,
      asset: "none",
      defect_evidence: [],
      is_actionable: false,
      negation_scope: false,
      is_historical_or_resolved: false,
      is_contextual_landmark: false,
      causal_relationship: null,
      decision_rationale: "Input lacks actionable defect predicate or asset mention",
      responsible_department_candidate: null,
      mention_type: "vague_complaint",
      confidence: 0,
      reason_codes: ["VAGUE_NO_DEFECT_SPECIFIED"]
    };
    return {
      complaint_id: complaintId,
      sanitized_text: sanitized,
      issue_candidates: [candidate],
      edges: [
        {
          source_id: "iss_0",
          target_id: "iss_0",
          relation_type: "UNCERTAIN",
          description: "Vague complaint without knowable defect"
        }
      ],
      proposed_departments: [],
      needs_review: true,
      review_reason: "UNCERTAIN_DEFECT",
      missing_public_location: true,
      relation_summary: "UNCERTAIN",
      reason_trace: ["Input lacks actionable defect predicate or asset mention"]
    };
  }
  const isSharedIncident = /\bpipe\s*(?:bhi\s*)?replace\b/i.test(normFull) && /\broad\s*(?:bhi\s*)?(?:dubara\s*)?banao\b/i.test(normFull) || /\bdono\s*pipe\s*aur\s*road\s*repair\b/i.test(normFull);
  const isSpatialProximityOnly = /\bpole\s*ke\s*paas\s*kachra\b/i.test(normFull) && (/\bpole\s*kharab\s*nahi\b/i.test(normFull) || !/\b(spark|taar|wire|current|blast)\b/i.test(normFull));
  let recipientDept = null;
  for (const [pat, dTarget] of RECIPIENT_PATTERNS2) {
    if (pat.test(normFull)) {
      recipientDept = dTarget;
      break;
    }
  }
  const hasRecipientPreamble = recipientDept !== null && (/\blekin\s+hamari\s+complaint\b/i.test(normFull) || /\bpar\s+asal\s+issue\b/i.test(normFull) || /\bko\s+bhi\s+bataya\s+tha\b/i.test(normFull) || /\bko\s+letter\s+likha\s+tha\b/i.test(normFull));
  const negatedDepts = /* @__PURE__ */ new Set();
  for (const [dept, lex] of Object.entries(DOMAIN_EVIDENCE2)) {
    if (lex.denials.some((den) => den.test(normFull))) {
      negatedDepts.add(dept);
    }
  }
  const hasCausalConsequence = CONSEQUENCE_INDICATORS2.some((pat) => pat.test(normFull));
  const hasElectricEvidence = DOMAIN_EVIDENCE2.kelectric.assets.some((pat) => pat.test(domainEvidenceText2(normFull, "kelectric")));
  const hasWaterMotorSymptom = hasElectricEvidence && /\b(?:pani\s+ki\s+)?motor\s+(?:band|nahi\s*chal|ruk\s*gayi|kharab)\b|\bwater\s*pump\s*band\b/i.test(
    normFull
  );
  const edges = [];
  const spanTuples = segmentSpansWithOffsets2(sanitized);
  const candidates = [];
  for (let idx = 0; idx < spanTuples.length; idx++) {
    const [sStart, sEnd, sRaw] = spanTuples[idx];
    const sNorm = normalizeRomanUrduText2(sRaw);
    for (const [dept, lex] of Object.entries(DOMAIN_EVIDENCE2)) {
      const evidenceText = domainEvidenceText2(sNorm, dept);
      const isHistMatch = HISTORICAL_RESOLVED_PATTERNS2.some((hp) => hp.test(sNorm));
      const isDenialMatch = lex.denials.some((den) => den.test(sNorm));
      const hasDeptAssetInClause = lex.assets.some((p) => p.test(sNorm));
      if (isDenialMatch || isHistMatch && hasDeptAssetInClause) {
        const isHist = isHistMatch;
        candidates.push({
          span_id: `iss_${idx}_${dept}`,
          span_start: sStart,
          span_end: sEnd,
          span_text: sRaw.trim(),
          normalized_text: sNorm,
          asset: dept,
          defect_evidence: [isHist ? "historical_or_resolved" : "explicitly_negated"],
          is_actionable: false,
          negation_scope: true,
          is_historical_or_resolved: isHist,
          is_contextual_landmark: false,
          causal_relationship: null,
          decision_rationale: isHist ? `Past issue for ${dept.toUpperCase()} reported resolved/repaired; not currently actionable` : `Explicit denial of active defect for ${dept.toUpperCase()}`,
          responsible_department_candidate: dept,
          mention_type: "negated_mention",
          department: dept,
          confidence: 0,
          reason_codes: [isHist ? `HISTORICAL_RESOLVED_${dept.toUpperCase()}` : `EXPLICIT_DENIAL_${dept.toUpperCase()}`]
        });
        continue;
      }
      if (hasRecipientPreamble && recipientDept === dept && !lex.defects.some((pat) => pat.test(sNorm))) {
        candidates.push({
          span_id: `iss_${idx}_${dept}`,
          span_start: sStart,
          span_end: sEnd,
          span_text: sRaw.trim(),
          normalized_text: sNorm,
          asset: dept,
          defect_evidence: ["recipient_mention_only"],
          is_actionable: false,
          negation_scope: false,
          is_historical_or_resolved: false,
          is_contextual_landmark: false,
          causal_relationship: null,
          decision_rationale: `Agency ${dept.toUpperCase()} mentioned as recipient/addressee only, not an active defect`,
          responsible_department_candidate: dept,
          mention_type: "recipient_mention",
          department: dept,
          confidence: 0,
          reason_codes: [`RECIPIENT_ONLY_${dept.toUpperCase()}`]
        });
        continue;
      }
      const isLandmarkCandidate = isSpatialProximityOnly && dept === "kelectric" || LANDMARK_MASKS2[dept] && new RegExp(LANDMARK_MASKS2[dept].source, "i").test(sNorm) && !lex.defects.some((pat) => pat.test(sNorm));
      if (isLandmarkCandidate) {
        candidates.push({
          span_id: `iss_${idx}_${dept}`,
          span_start: sStart,
          span_end: sEnd,
          span_text: sRaw.trim(),
          normalized_text: sNorm,
          asset: dept === "kelectric" ? "pole" : dept,
          defect_evidence: ["spatial_landmark_only"],
          is_actionable: false,
          negation_scope: false,
          is_historical_or_resolved: false,
          is_contextual_landmark: true,
          causal_relationship: null,
          decision_rationale: `Asset for ${dept.toUpperCase()} mentioned solely as spatial reference/landmark; no active physical defect`,
          responsible_department_candidate: dept,
          mention_type: "spatial_landmark",
          department: dept,
          confidence: 0,
          reason_codes: ["SPATIAL_LANDMARK_WITHOUT_DEFECT"]
        });
        continue;
      }
      if (dept === "kwsc" && hasWaterMotorSymptom && !hasIndependentWaterFault2(sNorm)) {
        candidates.push({
          span_id: `iss_${idx}_${dept}`,
          span_start: sStart,
          span_end: sEnd,
          span_text: sRaw.trim(),
          normalized_text: sNorm,
          asset: "water_motor",
          defect_evidence: ["consequence_of_power_outage"],
          is_actionable: false,
          negation_scope: false,
          is_historical_or_resolved: false,
          is_contextual_landmark: false,
          causal_relationship: "consequence_of_root",
          causal_target_dept: "kelectric",
          decision_rationale: "Private water pump/motor non-operation caused by electric power outage; root cause is electric",
          responsible_department_candidate: dept,
          mention_type: "consequence",
          department: dept,
          confidence: 0,
          reason_codes: ["CONSEQUENCE_WATER_MOTOR_SYMPTOM"]
        });
        continue;
      }
      if (dept === "kmc" && /^(?:footpath\s+aur\s+road\s+par|sarak\s+par|road\s+par)\b/i.test(sNorm)) {
        const dHits = lex.defects.filter((pat) => pat.test(sNorm));
        if (dHits.length === 0) {
          continue;
        }
      }
      if (dept === "kwsc" && /\bwater\s*pump\s*chowrangi\b/i.test(sNorm) && !/\b(pani|paani|sewer|gutter|supply|manhole|leak|leakage|burst|choke)\b/i.test(sNorm)) {
        continue;
      }
      if (dept === "kwsc" && /\b(gas|sui\s*gas)\b/i.test(sNorm) && !/\b(pani|water|sewer|gutter)\b/i.test(sNorm)) {
        continue;
      }
      if (dept === "ssgc" && !/\b(gas|chulha|flame|sui\s*gas|natural\s*gas)\b/i.test(normFull)) {
        continue;
      }
      if (dept === "kmc" && /\b(taar|wire|bijli)\b/i.test(sNorm) && !/\b(sarak|sadak|road|footpath|street\s*lights?|naali|naala|drainage)\b/i.test(sNorm)) {
        continue;
      }
      const assetHits = lex.assets.filter((pat) => pat.test(evidenceText));
      const defectHits = lex.defects.filter((pat) => pat.test(evidenceText));
      if (assetHits.length > 0 && defectHits.length > 0) {
        const isCausalRoot = hasCausalConsequence && (dept === "kelectric" || dept === "kwsc");
        candidates.push({
          span_id: `iss_${idx}_${dept}`,
          span_start: sStart,
          span_end: sEnd,
          span_text: sRaw.trim(),
          normalized_text: sNorm,
          asset: dept,
          defect_evidence: defectHits.map((d) => d.source),
          is_actionable: true,
          negation_scope: false,
          is_historical_or_resolved: false,
          is_contextual_landmark: false,
          causal_relationship: isCausalRoot ? "root_cause" : "independent",
          decision_rationale: `Affirmative active municipal defect identified for ${dept.toUpperCase()}`,
          responsible_department_candidate: dept,
          mention_type: "actionable_defect",
          department: dept,
          confidence: 0.95,
          reason_codes: [`AFFIRMATIVE_DEFECT_${dept.toUpperCase()}`]
        });
        reasonTrace.push(`Actionable defect for ${dept.toUpperCase()} in span '${sRaw.trim()}'`);
      }
    }
  }
  let actionableDepts = Array.from(
    new Set(
      candidates.filter((c) => c.is_actionable && c.department).map((c) => c.department)
    )
  ).sort();
  if (actionableDepts.length === 0) {
    for (const [dept, lex] of Object.entries(DOMAIN_EVIDENCE2)) {
      if (negatedDepts.has(dept)) continue;
      if (hasRecipientPreamble && recipientDept === dept) continue;
      if (isSpatialProximityOnly && dept === "kelectric") continue;
      if (dept === "kwsc" && hasWaterMotorSymptom && !hasIndependentWaterFault2(normFull)) {
        continue;
      }
      if (dept === "kmc" && DOMAIN_EVIDENCE2.kmc.denials.some((den) => den.test(normFull))) {
        if (!/\b(drainage\s*nala|drainage|street\s*lights?|naali|naala|nullah)\b/i.test(normFull)) {
          continue;
        }
      }
      if (dept === "kmc" && /\b(wire|taar)\b/i.test(normFull) && !/\b(gaddha|khadda|toot|dhans|pothole|sarak|sadak|road|footpath|street\s*lights?|naali|naala|drainage)\b/i.test(normFull)) {
        continue;
      }
      if (dept === "kwsc" && /\bwater\s*pump\s*chowrangi\b/i.test(normFull) && !/\b(pani|paani|sewer|gutter|supply|manhole|leak|leakage|burst|choke)\b/i.test(normFull)) {
        continue;
      }
      if (dept === "ssgc" && !/\b(gas|chulha|flame|sui\s*gas|natural\s*gas)\b/i.test(normFull)) continue;
      const evidenceText = domainEvidenceText2(normFull, dept);
      const aHits = lex.assets.filter((pat) => pat.test(evidenceText));
      let dHits = lex.defects.filter((pat) => pat.test(evidenceText));
      if (dept === "kelectric" && hasWaterMotorSymptom && aHits.length > 0 && dHits.length === 0) {
        dHits = [/power_outage_causing_water_motor_failure/i];
      }
      if (aHits.length > 0 && dHits.length > 0) {
        const isCausalRoot = hasCausalConsequence && (dept === "kelectric" || dept === "kwsc");
        actionableDepts.push(dept);
        candidates.push({
          span_id: `iss_fb_${dept}`,
          span_start: 0,
          span_end: sanitized.length,
          span_text: sanitized,
          normalized_text: normFull,
          asset: dept,
          defect_evidence: dHits.map((d) => d.source),
          is_actionable: true,
          negation_scope: false,
          is_historical_or_resolved: false,
          is_contextual_landmark: false,
          causal_relationship: isCausalRoot ? "root_cause" : "independent",
          decision_rationale: `Affirmative municipal defect identified from full complaint text for ${dept.toUpperCase()}`,
          responsible_department_candidate: dept,
          mention_type: "actionable_defect",
          department: dept,
          confidence: 0.9,
          reason_codes: [`FULL_TEXT_AFFIRMATIVE_DEFECT_${dept.toUpperCase()}`]
        });
      }
    }
    actionableDepts = Array.from(new Set(actionableDepts)).sort();
  }
  const CAUSAL_CONNECTOR_REGEX = /\b(?:jis\s*(?:ki\s*)?wajah\s*se|us\s*(?:ki\s*)?wajah\s*se|is\s*(?:wajah\s*se|i?s?\s*liye)|isi\s*liye|ke\s*sabab|ke\s*natijay\s*mein)\b/i;
  const causalMatch = CAUSAL_CONNECTOR_REGEX.exec(normFull);
  if (causalMatch && !isSharedIncident) {
    const preText = normFull.slice(0, causalMatch.index);
    const postRaw = normFull.slice(causalMatch.index + causalMatch[0].length);
    const consequenceClause = postRaw.split(/[.\n;]|\b(?:lekin|magar|aur\s+alag\s+se|alag\s+se)\b/i)[0];
    const consequenceEnd = causalMatch.index + causalMatch[0].length + consequenceClause.length;
    const deptsInPre = /* @__PURE__ */ new Set();
    const deptsInConsequence = /* @__PURE__ */ new Set();
    for (const [d, lex] of Object.entries(DOMAIN_EVIDENCE2)) {
      const preEv = domainEvidenceText2(preText, d);
      if (lex.assets.some((p) => p.test(preEv)) && lex.defects.some((p) => p.test(preEv))) {
        deptsInPre.add(d);
      }
      const consEv = domainEvidenceText2(consequenceClause, d);
      if (lex.assets.some((p) => p.test(consEv)) && lex.defects.some((p) => p.test(consEv))) {
        deptsInConsequence.add(d);
      }
    }
    for (const postDept of deptsInConsequence) {
      if (!deptsInPre.has(postDept)) {
        for (const preDept of deptsInPre) {
          for (const cand of candidates) {
            if (cand.department === postDept && cand.is_actionable && cand.span_start < consequenceEnd) {
              cand.is_actionable = false;
              cand.mention_type = "consequence";
              cand.causal_relationship = "consequence_of_root";
              cand.causal_target_dept = preDept;
              cand.decision_rationale = `Defect for ${postDept.toUpperCase()} is a stated consequence of ${preDept.toUpperCase()} root fault`;
            }
          }
          edges.push({
            source_id: preDept,
            target_id: postDept,
            relation_type: "CAUSES_CONTEXT_ONLY",
            description: `${postDept.toUpperCase()} is a stated consequence caused by ${preDept.toUpperCase()}`
          });
        }
      }
    }
    actionableDepts = Array.from(
      new Set(
        candidates.filter((c) => c.is_actionable && c.department).map((c) => c.department)
      )
    ).sort();
  }
  let relationSummary = "UNCERTAIN";
  if (isSharedIncident && actionableDepts.length >= 2) {
    relationSummary = "SAME_INCIDENT_DIFFERENT_REPAIRS";
    for (let i = 0; i < actionableDepts.length; i++) {
      for (let j = i + 1; j < actionableDepts.length; j++) {
        edges.push({
          source_id: actionableDepts[i],
          target_id: actionableDepts[j],
          relation_type: "SAME_INCIDENT_DIFFERENT_REPAIRS",
          description: "Shared physical incident requires separate distinct repairs"
        });
      }
    }
  } else if (actionableDepts.length > 1) {
    relationSummary = "INDEPENDENT";
    for (let i = 0; i < actionableDepts.length; i++) {
      for (let j = i + 1; j < actionableDepts.length; j++) {
        edges.push({
          source_id: actionableDepts[i],
          target_id: actionableDepts[j],
          relation_type: "INDEPENDENT",
          description: "Independent civic defects requiring separate municipal teams"
        });
      }
    }
  } else if (actionableDepts.length === 1) {
    if (isSpatialProximityOnly) {
      relationSummary = "SPATIAL_PROXIMITY_ONLY";
      edges.push({
        source_id: actionableDepts[0],
        target_id: "spatial",
        relation_type: "SPATIAL_PROXIMITY_ONLY",
        description: "Asset mentioned solely as landmark"
      });
    } else if (hasRecipientPreamble) {
      relationSummary = "RECIPIENT_ONLY";
      edges.push({
        source_id: actionableDepts[0],
        target_id: "recipient",
        relation_type: "RECIPIENT_ONLY",
        description: "Other department mentioned as recipient"
      });
    } else if (hasCausalConsequence || edges.some((e) => e.relation_type === "CAUSES_CONTEXT_ONLY")) {
      relationSummary = "CAUSES_CONTEXT_ONLY";
      if (!edges.some((e) => e.relation_type === "CAUSES_CONTEXT_ONLY")) {
        edges.push({
          source_id: actionableDepts[0],
          target_id: "consequence",
          relation_type: "CAUSES_CONTEXT_ONLY",
          description: "Root civic cause with non-actionable symptom"
        });
      }
    } else if (negatedDepts.size > 0) {
      relationSummary = "NEGATED";
      edges.push({
        source_id: actionableDepts[0],
        target_id: "negated",
        relation_type: "NEGATED",
        description: "Alternative department explicitly negated"
      });
    } else {
      relationSummary = "SINGLE";
      edges.push({
        source_id: actionableDepts[0],
        target_id: actionableDepts[0],
        relation_type: "SINGLE",
        description: "Single distinct municipal defect"
      });
    }
  } else {
    relationSummary = "UNCERTAIN";
    edges.push({
      source_id: "none",
      target_id: "none",
      relation_type: "UNCERTAIN",
      description: "No actionable civic defect identified"
    });
  }
  const hasSpecificLocation = LOCATION_INDICATORS2.some((pat) => pat.test(normFull));
  const missingLocation = !hasSpecificLocation && actionableDepts.length > 0;
  if (missingLocation) {
    reasonTrace.push(
      "Complaint contains actionable defect but lacks specific public street/landmark details (INCOMPLETE_PUBLIC_LOCATION)"
    );
  }
  let needsReview = actionableDepts.length === 0;
  let reviewReason = needsReview ? "UNCERTAIN_DEFECT" : null;
  if (actionableDepts.length >= 1 && spanTuples.length > 1) {
    for (let sIdx = 0; sIdx < spanTuples.length; sIdx++) {
      const [, , stRaw] = spanTuples[sIdx];
      const stNorm = normalizeRomanUrduText2(stRaw);
      const spanGrounded = candidates.some(
        (c) => c.span_id.startsWith(`iss_${sIdx}_`) && c.is_actionable && c.department && actionableDepts.includes(c.department)
      );
      if (!spanGrounded) {
        const isBenign = candidates.some(
          (c) => c.span_id.startsWith(`iss_${sIdx}_`) && ["consequence", "recipient_mention", "spatial_landmark", "negated_mention"].includes(
            c.mention_type
          )
        );
        if (!isBenign) {
          const precedingSeparator = sIdx > 0 ? sanitized.slice(spanTuples[sIdx - 1][1], spanTuples[sIdx][0]) : "";
          if (/\b(?:alag\s+se|doosra\s+masla|is\s+ke\s+ilawa)\b/i.test(precedingSeparator)) {
            needsReview = true;
            reviewReason = "INCOMPLETE_SECONDARY_ISSUE";
            reasonTrace.push("An explicitly declared secondary issue lacks a grounded municipal fault.");
            break;
          }
          const unroutedDeptsInSpan = /* @__PURE__ */ new Set();
          for (const [otherDept, oLex] of Object.entries(DOMAIN_EVIDENCE2)) {
            if (!actionableDepts.includes(otherDept) && !oLex.denials.some((den) => den.test(stNorm))) {
              const evidenceText = domainEvidenceText2(stNorm, otherDept);
              const hasAsset = oLex.assets.some((pat) => pat.test(evidenceText));
              const hasDefect = oLex.defects.some((pat) => pat.test(evidenceText));
              if (hasAsset && hasDefect) {
                unroutedDeptsInSpan.add(otherDept);
              }
            }
          }
          if (unroutedDeptsInSpan.size > 0) {
            needsReview = true;
            reviewReason = "POSSIBLE_UNROUTED_SECONDARY_ISSUE";
            reasonTrace.push(
              `Secondary clause contains unrouted civic defect indicators for ${Array.from(unroutedDeptsInSpan).sort().join(", ")}; flagged for human triage (POSSIBLE_UNROUTED_SECONDARY_ISSUE)`
            );
            break;
          }
        }
      }
    }
  }
  if (/\b(?:aur\s+alag(?:\s+se)?|alag\s+se|doosra\s+masla(?:\s+ye\s+hai\s+ke)?|is\s+ke\s+ilawa|lekin|magar)\W*$/i.test(normFull)) {
    needsReview = true;
    reviewReason = "INCOMPLETE_SECONDARY_ISSUE";
    reasonTrace.push("Complaint ends at an unfinished issue connector; a missing fault cannot be inferred.");
  }
  return {
    complaint_id: complaintId,
    sanitized_text: sanitized,
    issue_candidates: candidates,
    edges,
    proposed_departments: actionableDepts,
    needs_review: needsReview,
    review_reason: reviewReason,
    missing_public_location: missingLocation,
    relation_summary: relationSummary,
    reason_trace: reasonTrace
  };
}
var DECISION_POLICY2 = "v11_hybrid_ml_relation_v9";
var ROAD_LOCATION2 = /\b(?:road|sarak|sadak|foot\s*path|bridge|pul|chowk|chauraha|flyover|underpass)(?:\s+(?:number|no\.?|#)\s*\d+)?\s+(?:par|pe|per|mein|me|ke\s+(?:paas|qareeb))\b/g;
function hasDomainKeywordSupport2(lowText, dept, hasGroundedIssue) {
  const lexicon = DOMAIN_EVIDENCE2[dept];
  if (!lexicon) return true;
  const clauses = segmentSpansWithOffsets2(lowText).map(([, , clause]) => clause);
  const assetClauses = clauses.map((clause) => domainEvidenceText2(clause, dept)).filter((clause) => lexicon.assets.some((p) => p.test(clause)));
  if (assetClauses.length) {
    return assetClauses.some((clause) => {
      if (lexicon.defects.some((pattern) => pattern.test(clause))) return true;
      if (/\b(?:dekha|dekhi|dekhe)\s+tha\b/i.test(clause)) return false;
      if (/\b(?:pata|maloom|samajh)\s*na?h?i\b[^.!?;]{0,60}\b(?:ya|or)\b/i.test(clause)) return false;
      if (/\b(?:pata|maloom|samajh)\s*na?h?i\b.*\b(?:kya|kahan|kis)\s+(?:masla|kharabi|wajah|fault)\b/i.test(clause) && !lexicon.defects.some((p) => p.test(clause)))
        return false;
      if (dept !== "kmc") return true;
      const outsideAddress = clause.replace(ROAD_LOCATION2, " ");
      return lexicon.assets.some((pattern) => pattern.test(outsideAddress));
    });
  }
  const contextOnlyAsset = clauses.some((clause) => lexicon.assets.some((p) => p.test(clause)));
  return !hasGroundedIssue && !contextOnlyAsset && lexicon.defects.some((p) => p.test(domainEvidenceText2(lowText, dept)));
}
function extractV11Features2(text, artifact) {
  const textLower = (text || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").trim();
  const wordVocabSize = Object.keys(artifact.word_vocab).length;
  const charVocabSize = Object.keys(artifact.char_vocab).length;
  const totalFeatures = wordVocabSize + charVocabSize;
  const featureVector = new Float64Array(totalFeatures);
  const wordTokens = textLower.match(/[\p{L}\p{N}_]{2,}/gu) || [];
  const wordCounts = /* @__PURE__ */ new Map();
  for (let i = 0; i < wordTokens.length; i++) {
    const uni = wordTokens[i];
    const uniIdx = artifact.word_vocab[uni];
    if (typeof uniIdx === "number") {
      wordCounts.set(uniIdx, (wordCounts.get(uniIdx) ?? 0) + 1);
    }
    if (i < wordTokens.length - 1) {
      const bi = `${uni} ${wordTokens[i + 1]}`;
      const biIdx = artifact.word_vocab[bi];
      if (typeof biIdx === "number") {
        wordCounts.set(biIdx, (wordCounts.get(biIdx) ?? 0) + 1);
      }
    }
  }
  let wordNormSq = 0;
  for (const [col, count] of wordCounts.entries()) {
    const tf = 1 + Math.log(count);
    const val = tf * artifact.word_idf[col];
    featureVector[col] = val;
    wordNormSq += val * val;
  }
  const wordNorm = Math.sqrt(wordNormSq);
  if (wordNorm > 0) {
    for (const col of wordCounts.keys()) {
      featureVector[col] /= wordNorm;
    }
  }
  const charOffset = wordVocabSize;
  const wsTokens = textLower.split(/\s+/).filter(Boolean);
  const charCounts = /* @__PURE__ */ new Map();
  for (const word of wsTokens) {
    const padded = Array.from(` ${word} `);
    const len = padded.length;
    for (let n = 3; n <= 5; n++) {
      for (let i = 0; i <= len - n; i++) {
        const sub = padded.slice(i, i + n).join("");
        const col = artifact.char_vocab[sub];
        if (typeof col === "number") {
          charCounts.set(col, (charCounts.get(col) ?? 0) + 1);
        }
      }
    }
  }
  let charNormSq = 0;
  for (const [col, count] of charCounts.entries()) {
    const tf = 1 + Math.log(count);
    const val = tf * artifact.char_idf[col];
    featureVector[charOffset + col] = val;
    charNormSq += val * val;
  }
  const charNorm = Math.sqrt(charNormSq);
  if (charNorm > 0) {
    for (const col of charCounts.keys()) {
      featureVector[charOffset + col] /= charNorm;
    }
  }
  return featureVector;
}
function predictV11RawProbabilities2(features, artifact) {
  const result = {};
  for (let j = 0; j < artifact.departments.length; j++) {
    const dept = artifact.departments[j];
    const deptClf = artifact.classifiers[j];
    if (deptClf.calibrated && deptClf.calibrated.length > 0) {
      const folds = deptClf.calibrated;
      let sumProb = 0;
      for (let k = 0; k < folds.length; k++) {
        const fold = folds[k];
        const coef = fold.coef;
        let df = fold.intercept[0] ?? 0;
        for (let i = 0; i < coef.length; i++) {
          const fi = features[i];
          if (fi !== 0) {
            df += coef[i] * fi;
          }
        }
        const z = fold.a * df + fold.b;
        const prob = 1 / (1 + Math.exp(z));
        sumProb += prob;
      }
      result[dept] = sumProb / folds.length;
    } else if (deptClf.coef && deptClf.intercept) {
      let score = deptClf.intercept[0] ?? 0;
      const coef = deptClf.coef;
      for (let i = 0; i < coef.length; i++) {
        const fi = features[i];
        if (fi !== 0) {
          score += coef[i] * fi;
        }
      }
      result[dept] = 1 / (1 + Math.exp(-score));
    } else {
      result[dept] = 0;
    }
  }
  return result;
}
function resolveV11CivicRelations2(text, rawProbs) {
  const probs = { ...rawProbs };
  const notes = [];
  const low = (text || "").toLowerCase();
  const englishPower = /\b(?:load\s*shedding|power\s*cut|continuous\s+power\s+cut|feeder\s+down|feeder\s+tripping)\b/i;
  const englishBuilding = /\b(?:stop-work\s*order|seal\s+the\s+premises|unauthorized\s+construction|demolition\s+order)\b/i;
  if (englishPower.test(low)) {
    probs.kelectric = Math.max(probs.kelectric ?? 0, 0.85);
    notes.push("Boosted K-Electric: English power terms detected");
  }
  if (englishBuilding.test(low)) {
    probs.sbca = Math.max(probs.sbca ?? 0, 0.85);
    notes.push("Boosted SBCA: English building control terms detected");
  }
  const waterPressure = /\b(?:water|pani|paani)(?:\s+supply)?(?:\s+ka)?\s+(?:intihai\s+|bohot\s+|bht\s+)?(?:low|kam|zero)\s+pressure\b|\b(?:water|pani|paani)\s+(?:ka\s+)?pressure\b|\bpressure\s+(?:intihai\s+)?kam\s+hai\s+(?:pani|motor)\b|\bpressure\s+intihai\s+kam\s+hai\s+motor\b/i;
  const gasEvidence = /\b(?:gas|sui\s*gas|chulha|stove|gas\s*meter|flame|methane)\b/i;
  if (waterPressure.test(low) && !gasEvidence.test(low)) {
    if ((probs.ssgc ?? 0) > 0.1) {
      probs.ssgc = 0.05;
      notes.push("Suppressed SSGC: 'pressure' refers to water supply, not gas");
    }
  }
  const buildingExcavation = /\b(?:basement|foundation|shoring|building|house|makan|wall|deewar|pillar)\b.*\b(?:excavation|khudai)\b|\b(?:excavation|khudai)\b.*\b(?:basement|foundation|shoring|building|house|wall|deewar|crack)\b/i;
  if (buildingExcavation.test(low) && !gasEvidence.test(low)) {
    if ((probs.ssgc ?? 0) > 0.1) {
      probs.ssgc = 0.05;
      notes.push("Suppressed SSGC: Excavation relates to building construction, no gas pipeline mentioned");
    }
  }
  const electricalHazard = /\b(?:wire|taar|taaren|cable|pole|khamba|transformer|current|sparks?|snapping)\b/i;
  const roadStructuralDefect = /\b(?:khadda|khadday|gadda|gadday|pothole|potholes|toota|tooti|toote|tuta|tuti|tute|toot\s*phoot|tut\s*phut|damaged?|crater|dhans|asphalt|carpeting|encroachment|thela|vendor)\b|\b(?:road|sarak|sadak|rod|gali|foot\s*path)\b[^\.\,\;]{0,40}\b(?:toot|tut)\b|\b(?:toot|tut)\b[^\.\,\;]{0,40}\b(?:road|sarak|sadak|rod|gali|foot\s*path)\b/i;
  if (electricalHazard.test(low)) {
    if (!roadStructuralDefect.test(low)) {
      if ((probs.kmc ?? 0) > 0.15) {
        probs.kmc = 0.05;
        notes.push("Suppressed KMC: Road/footpath is location of electrical hazard without structural road defect");
      }
    }
  }
  const wasteEvidence = /\b(?:kachra|kachray|garbage|trash|safai|dustbin|dhair|dumper|sweeper|malba|kura|dumpster|dumped|waste)\b/i;
  if ((probs.sswmb ?? 0) > 0.2 && !wasteEvidence.test(low)) {
    probs.sswmb = 0.05;
    notes.push("Suppressed SSWMB: No affirmative waste/garbage tokens found");
  }
  const motorConsequence = /\b(?:pani\s+ki\s+)?motor\s+(?:nahi\s+chal\s+rahi|band\s+hai|ruk\s+gai)\b|\bwater\s+pump\s+band\b/i;
  if ((probs.kelectric ?? 0) > 0.4 && motorConsequence.test(low)) {
    if (!/\b(?:sarkari|main|public)\s+(?:water\s+)?(?:line|pipe|pipeline)\b|\bpani\s+ki\s+supply\s+band\b/i.test(low)) {
      if ((probs.kwsc ?? 0) > 0.2) {
        probs.kwsc = Math.min(probs.kwsc ?? 0, 0.15);
        notes.push("Suppressed KWSC: Domestic water motor failure is downstream symptom of power outage");
      }
    }
  }
  const trafficConsequence = /\b(?:traffic\s+jam|gariyan\s+phans\s+rahi|gariyan\s+ruk\s+rahi)\b/i;
  const roadActualDamage = /\b(?:sarak|road)\s+(?:dhans\s+gai|toot\s+gai|baith\s+gai|khadday\s+par\s+gaye|parat\s+ukhad\s+gai)\b|\b(?:pothole|khadda|gadda|crater|asphalt|footpath\s+toot)\b/i;
  if ((probs.kwsc ?? 0) > 0.4 && trafficConsequence.test(low)) {
    if (!roadActualDamage.test(low) && !/\b(?:sarak|road)\s+(?:kharab|tooti)\b/i.test(low)) {
      if ((probs.kmc ?? 0) > 0.2) {
        probs.kmc = Math.min(probs.kmc ?? 0, 0.15);
        notes.push("Suppressed KMC: Traffic congestion is downstream effect of sewer overflow");
      }
    }
  }
  const wetRoadOnly = /\broad\s+geeli\s+hai\b|\bsarak\s+par\s+pani\s+hai\b/i;
  if ((probs.kwsc ?? 0) > 0.4 && wetRoadOnly.test(low)) {
    if (!roadActualDamage.test(low)) {
      probs.kmc = Math.min(probs.kmc ?? 0, 0.15);
      notes.push("Suppressed KMC: Road is wet from water pipe leak without structural pavement damage");
    }
  }
  const explicitDeptDenials = [
    {
      dept: "ssgc",
      pattern: /\b(?:ye\s+)?gas\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\bgas\s+bilkul\s+theek\s+hai\b/i
    },
    {
      dept: "kmc",
      pattern: /\b(?:ye\s+)?(?:sarak|road|sadak)\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\b(?:sarak|road|sadak)\s+(?:bilkul\s+)?theek\s+hai\b|\b(?:koi\s+)?(?:khadda|gadda|damage)\s+nahi\b|\broad\s+kharab\s+nahi\b/i
    },
    {
      dept: "kelectric",
      pattern: /\b(?:ye\s+)?(?:bijli|light|electric)\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\btaar\s+(?:safe|theek)\s+hai\b|\bwire\s+se\s+khatra\s+nahi\b/i
    },
    {
      dept: "kwsc",
      pattern: /\b(?:ye\s+)?(?:pani|water|sewer|gutter)\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\bpaani\s+theek\s+hai\b/i
    },
    {
      dept: "sswmb",
      pattern: /\b(?:ye\s+)?(?:kachra|garbage|safai)\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\bkachra\s+nahi\s+hai\b|\bsafai\s+theek\s+hai\b/i
    },
    {
      dept: "sbca",
      pattern: /\b(?:ye\s+)?(?:building|construction)\s+ka\s+(?:koi\s+)?(?:masla|issue|masalah|problem)\s+nahi\b|\bbuilding\s+theek\s+hai\b|\bkoi\s+crack\s+nahi\b/i
    }
  ];
  for (const { dept, pattern } of explicitDeptDenials) {
    if (pattern.test(low)) {
      probs[dept] = 0.05;
      notes.push(`Suppressed ${dept}: Explicit denial of issue or confirmed defect-free`);
    }
  }
  const gasLeakDenial = /\bgas\s+(?:leak|leek)\s+nahi\b|\bboo\s+(?:bilkul\s+)?nahi\b|\bkoi\s+leakage\s+nahi\b/i;
  if (gasLeakDenial.test(low)) {
    notes.push("Noted: Gas leak explicitly denied");
  }
  const recipientMentions = [
    {
      dept: "kelectric",
      mention: /\bk-?electric\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:bijli|taar|voltage|transformer|light|current|feeder|meter|power|load\s*shedding)\b/i
    },
    {
      dept: "kmc",
      mention: /\bkmc\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:sarak|road|sadak|footpath|flyover|bridge|khadda|pothole|underpass|street\s*light)\b/i
    },
    {
      dept: "kwsc",
      mention: /\b(?:kwsc|kwsb|water\s+board)\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:pani|paani|water|sewer|sewerage|gutter|gatar|line\s+phat|pipe|drain)\b/i
    },
    {
      dept: "ssgc",
      mention: /\bssgc\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:gas|sui\s*gas|cylinder|chulha|pipeline|meter)\b/i
    },
    {
      dept: "sswmb",
      mention: /\bsswmb\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:kachra|garbage|trash|safai|dustbin|dhair|dumper|sweeper)\b/i
    },
    {
      dept: "sbca",
      mention: /\bsbca\s+(?:wale|walay|team|staff|ko\s+chahiye|please|hazrat)\b/i,
      fault: /\b(?:building|imarat|construction|floor|chath|daraar|crack|demolition)\b/i
    }
  ];
  for (const { dept, mention, fault } of recipientMentions) {
    if (mention.test(low) && !fault.test(low)) {
      probs[dept] = 0.05;
      notes.push(`Suppressed ${dept}: Entity addressed as message recipient, not fault owner`);
    }
  }
  const buildingEvidence = /\b(?:building|imarat|construction|floor|chath|daraar|crack|demolition|basement|pillar|plaza|makan|plot|premises|shutter)\b/i;
  if ((probs.ssgc ?? 0) > 0.2 && !gasEvidence.test(low)) {
    probs.ssgc = 0.05;
    notes.push("Suppressed SSGC: No affirmative gas infrastructure tokens found");
  }
  if ((probs.sbca ?? 0) > 0.2 && !buildingEvidence.test(low)) {
    probs.sbca = 0.05;
    notes.push("Suppressed SBCA: No affirmative building control tokens found");
  }
  return { resolvedProbs: probs, notes };
}
function classifyClauseLevel2(text, artifact, relationResult, suppressed, alreadySelected) {
  const clauseSelectedDepartments = [];
  const clauseNotes = [];
  const spans = segmentSpansWithOffsets2(text);
  if (spans.length <= 1) {
    return { clauseSelectedDepartments, clauseNotes };
  }
  for (let idx = 0; idx < spans.length; idx++) {
    const [, , clauseRaw] = spans[idx];
    const clauseNorm = normalizeRomanUrduText2(clauseRaw).trim();
    const words3 = clauseNorm.split(/\s+/).filter(Boolean);
    if (words3.length < 3) continue;
    const clauseFeatures = extractV11Features2(clauseNorm, artifact);
    const clauseRawProbs = predictV11RawProbabilities2(clauseFeatures, artifact);
    const { resolvedProbs: clauseCivicProbs } = resolveV11CivicRelations2(clauseNorm, clauseRawProbs);
    for (const dept of artifact.departments) {
      if (suppressed.includes(dept) || alreadySelected.includes(dept)) continue;
      if (relationResult.issue_candidates.some((c) => c.department === dept && c.span_id.startsWith(`iss_${idx}_`) && (c.negation_scope || c.mention_type === "negated_mention"))) continue;
      const thresh = artifact.thresholds[dept] ?? 0.5;
      if (clauseCivicProbs[dept] >= thresh) {
        const lex = DOMAIN_EVIDENCE2[dept];
        const evidence = domainEvidenceText2(clauseNorm, dept);
        if (!lex || !lex.assets.some((p) => p.test(evidence)) || !lex.defects.some((p) => p.test(evidence))) {
          continue;
        }
        if (hasDomainKeywordSupport2(clauseNorm, dept, false)) {
          if (!clauseSelectedDepartments.includes(dept)) {
            clauseSelectedDepartments.push(dept);
            clauseNotes.push(
              `Clause-level ML selected ${dept.toUpperCase()} in span '${clauseRaw.trim()}' (prob: ${clauseCivicProbs[dept].toFixed(2)})`
            );
          }
        }
      }
    }
  }
  return { clauseSelectedDepartments, clauseNotes };
}
function classifyV11RelationAware2(text, artifact, complaintId) {
  const features = extractV11Features2(text, artifact);
  const rawProbabilities = predictV11RawProbabilities2(features, artifact);
  const { resolvedProbs: civicProbs, notes: civicNotes } = resolveV11CivicRelations2(text, rawProbabilities);
  const relationResult = analyzeComplaintRelationAware2(text, complaintId);
  const notes = [...relationResult.reason_trace, ...civicNotes];
  const mlSelected = [];
  const ruleSelected = [...relationResult.proposed_departments];
  const suppressed = [];
  if (relationResult.needs_review && relationResult.review_reason === "OUT_OF_SCOPE") {
    return {
      departments: [],
      probabilities: { ...civicProbs },
      rawProbabilities,
      relation: relationResult.relation_summary,
      issueCandidates: relationResult.issue_candidates,
      edges: relationResult.edges,
      needsReview: true,
      reviewReason: "OUT_OF_SCOPE",
      missingPublicLocation: false,
      notes: [...notes, "Decision Policy: Protected out-of-scope non-municipal grievance from auto-routing"],
      modelVersion: artifact.version,
      decisionPolicy: DECISION_POLICY2,
      mlSelectedDepartments: [],
      clauseSelectedDepartments: [],
      ruleSelectedDepartments: [],
      suppressedDepartments: [],
      finalReason: "Out-of-scope non-municipal grievance routed to administrative triage"
    };
  }
  for (const edge of relationResult.edges) {
    if (edge.relation_type === "CAUSES_CONTEXT_ONLY" && edge.target_id && edge.target_id !== "consequence") {
      const targetDept = edge.target_id;
      if (artifact.departments.includes(targetDept) && !suppressed.includes(targetDept) && !ruleSelected.includes(targetDept)) {
        suppressed.push(targetDept);
        notes.push(`Suppressed ${targetDept.toUpperCase()} via relation edge: secondary consequence of ${edge.source_id.toUpperCase()}`);
      }
    }
  }
  for (const cand of relationResult.issue_candidates) {
    if (cand.department && !suppressed.includes(cand.department) && !ruleSelected.includes(cand.department)) {
      if (cand.mention_type === "consequence") {
        suppressed.push(cand.department);
        notes.push(`Suppressed ${cand.department.toUpperCase()}: candidate identified as causal consequence symptom`);
      } else if (cand.mention_type === "negated_mention" || cand.negation_scope) {
        suppressed.push(cand.department);
        notes.push(`Suppressed ${cand.department.toUpperCase()}: explicitly negated or historically resolved defect`);
      } else if (cand.mention_type === "recipient_mention" || cand.mention_type === "spatial_landmark") {
        suppressed.push(cand.department);
        notes.push(`Suppressed ${cand.department.toUpperCase()}: context-only mention`);
      }
    }
  }
  for (const dept of artifact.departments) {
    const thresh = artifact.thresholds[dept] ?? 0.5;
    if (civicProbs[dept] >= thresh) {
      mlSelected.push(dept);
    }
  }
  const { clauseSelectedDepartments, clauseNotes } = classifyClauseLevel2(
    text,
    artifact,
    relationResult,
    suppressed,
    ruleSelected
  );
  notes.push(...clauseNotes);
  const finalDepartments = [];
  const lowText = normalizeRomanUrduText2(text);
  for (const dept of artifact.departments) {
    if (suppressed.includes(dept)) {
      continue;
    }
    const mlPass = mlSelected.includes(dept);
    const rulePass = ruleSelected.includes(dept);
    const clausePass = clauseSelectedDepartments.includes(dept);
    if (rulePass) {
      finalDepartments.push(dept);
    } else if (mlPass) {
      if (hasDomainKeywordSupport2(lowText, dept, ruleSelected.length > 0)) {
        finalDepartments.push(dept);
      } else {
        notes.push(`Filtered unsupported ML candidate ${dept.toUpperCase()}: no domain asset or defect tokens present`);
      }
    } else if (clausePass) {
      finalDepartments.push(dept);
    }
  }
  finalDepartments.sort();
  const calibratedProbs = { ...civicProbs };
  for (const dept of artifact.departments) {
    const thresh = artifact.thresholds[dept] ?? 0.5;
    if (finalDepartments.includes(dept)) {
      calibratedProbs[dept] = Math.max(calibratedProbs[dept], thresh);
    } else {
      const maxPermitted = thresh * 0.4;
      calibratedProbs[dept] = Math.min(calibratedProbs[dept], maxPermitted);
    }
  }
  let needsReview = false;
  let reviewReason = null;
  if (finalDepartments.length === 0) {
    needsReview = true;
    reviewReason = relationResult.review_reason || "UNCERTAIN_DEFECT";
    notes.push("No actionable municipal department met confidence threshold or rule criteria (Needs Review)");
  } else if (relationResult.review_reason === "INCOMPLETE_SECONDARY_ISSUE") {
    needsReview = true;
    reviewReason = relationResult.review_reason;
  } else if (relationResult.needs_review && relationResult.review_reason === "POSSIBLE_UNROUTED_SECONDARY_ISSUE") {
    if (finalDepartments.length <= ruleSelected.length) {
      needsReview = true;
      reviewReason = "POSSIBLE_UNROUTED_SECONDARY_ISSUE";
    }
  }
  const finalReason = finalDepartments.length > 0 ? `Routed to [${finalDepartments.join(", ").toUpperCase()}] via hybrid ML-relation policy (ML: [${mlSelected.join(", ")}], Clause: [${clauseSelectedDepartments.join(", ")}], Rules: [${ruleSelected.join(", ")}])` : `Routing deferred to human review: ${reviewReason}`;
  const allDepts = ["kmc", "kwsc", "kelectric", "ssgc", "sswmb", "sbca"];
  const DEPT_NAMES_RECORD = {
    kelectric: "K-Electric",
    kmc: "Karachi Metropolitan Corporation (KMC)",
    kwsc: "Karachi Water & Sewerage Corporation (KWSC)",
    ssgc: "Sui Southern Gas Company (SSGC)",
    sswmb: "Sindh Solid Waste Management Board (SSWMB)",
    sbca: "Sindh Building Control Authority (SBCA)"
  };
  const decisionRecords = allDepts.map((d) => {
    const prob = calibratedProbs[d] ?? 0;
    const thresh = artifact.thresholds[d] ?? 0.25;
    const isSel = finalDepartments.includes(d);
    const isSupp = suppressed.includes(d);
    const status = isSel ? "SELECTED" : isSupp ? "SUPPRESSED" : "REJECTED";
    let source = "STATISTICAL_ML";
    let reason = "";
    if (isSel) {
      if (ruleSelected.includes(d) && mlSelected.includes(d)) {
        source = "HYBRID";
        reason = `Grounded affirmative civic defect and model passed decision threshold (prob: ${prob.toFixed(2)} >= ${thresh.toFixed(2)})`;
      } else if (ruleSelected.includes(d)) {
        source = "CIVIC_GROUNDING";
        reason = `Grounded independent civic defect in complaint text`;
      } else {
        source = "STATISTICAL_ML";
        reason = `Statistical ML candidate passed decision threshold (prob: ${prob.toFixed(2)} >= ${thresh.toFixed(2)})`;
      }
    } else if (isSupp) {
      source = "CAUSAL_SUPPRESSION";
      reason = `Suppressed ${d.toUpperCase()}: Causal symptom or contextual reference`;
    } else {
      source = "THRESHOLD_FAIL";
      reason = `Below decision threshold (prob: ${prob.toFixed(2)} < ${thresh.toFixed(2)})`;
    }
    return {
      department: d,
      departmentName: DEPT_NAMES_RECORD[d] || d.toUpperCase(),
      status,
      probability: prob,
      threshold: thresh,
      evidenceSpans: [],
      decisionSource: source,
      reason
    };
  });
  return {
    departments: finalDepartments,
    probabilities: calibratedProbs,
    rawProbabilities,
    thresholds: { ...artifact.thresholds },
    decisionRecords,
    relation: finalDepartments.length > 1 && relationResult.relation_summary !== "SAME_INCIDENT_DIFFERENT_REPAIRS" ? "INDEPENDENT" : relationResult.relation_summary,
    issueCandidates: relationResult.issue_candidates,
    edges: relationResult.edges,
    needsReview,
    reviewReason,
    missingPublicLocation: relationResult.missing_public_location,
    notes,
    modelVersion: artifact.version,
    decisionPolicy: DECISION_POLICY2,
    mlSelectedDepartments: mlSelected,
    clauseSelectedDepartments,
    ruleSelectedDepartments: ruleSelected,
    suppressedDepartments: suppressed,
    finalReason
  };
}
var MAX_WORDS2 = 200;
var words2 = (text) => text.trim().split(/\s+/).filter(Boolean).length;
var WATER_POWER2 = {
  id: "water_power_relation",
  kind: "choice",
  prompt: {
    en: "Is the public water supply separately disrupted, or is water unavailable only because the electricity outage stopped your own pump?",
    ur: "\u06A9\u06CC\u0627 \u067E\u0627\u0646\u06CC \u06A9\u06CC \u0633\u0631\u06A9\u0627\u0631\u06CC \u0633\u067E\u0644\u0627\u0626\u06CC \u0627\u0644\u06AF \u0633\u06D2 \u0628\u0646\u062F \u06C1\u06D2\u060C \u06CC\u0627 \u0628\u062C\u0644\u06CC \u0646\u06C1 \u06C1\u0648\u0646\u06D2 \u06A9\u06CC \u0648\u062C\u06C1 \u0633\u06D2 \u0622\u067E \u06A9\u06CC \u0627\u067E\u0646\u06CC \u0645\u0648\u0679\u0631 \u0646\u06C1\u06CC\u06BA \u0686\u0644 \u0631\u06C1\u06CC\u061F",
    romanUrdu: "Kya public pani ki supply alag se band hai, ya sirf bijli na hone ki wajah se aap ki apni motor nahi chal rahi?"
  },
  options: [
    {
      value: "independent_supply",
      label: {
        en: "The public water supply has its own problem",
        ur: "\u067E\u0627\u0646\u06CC \u06A9\u06CC \u0633\u0631\u06A9\u0627\u0631\u06CC \u0633\u067E\u0644\u0627\u0626\u06CC \u06A9\u0627 \u0627\u0644\u06AF \u0645\u0633\u0626\u0644\u06C1 \u06C1\u06D2",
        romanUrdu: "Public pani ki supply ka alag masla hai"
      }
    },
    {
      value: "power_caused_motor",
      label: {
        en: "Only my pump stopped because of the power outage",
        ur: "\u0635\u0631\u0641 \u0628\u062C\u0644\u06CC \u0628\u0646\u062F \u06C1\u0648\u0646\u06D2 \u0633\u06D2 \u0645\u06CC\u0631\u06CC \u0645\u0648\u0679\u0631 \u0628\u0646\u062F \u06C1\u06D2",
        romanUrdu: "Sirf bijli band hone se meri motor band hai"
      }
    },
    {
      value: "unsure",
      label: {
        en: "I am not sure",
        ur: "\u0645\u062C\u06BE\u06D2 \u06CC\u0642\u06CC\u0646 \u0646\u06C1\u06CC\u06BA",
        romanUrdu: "Mujhe yaqeen nahi"
      }
    }
  ]
};
var INCOMPLETE_SECONDARY2 = {
  id: "incomplete_secondary_relation",
  kind: "details",
  prompt: {
    en: "You started mentioning an additional municipal issue. Please provide details about what else needs repair or attention.",
    ur: "\u0622\u067E \u0646\u06D2 \u0627\u06CC\u06A9 \u0627\u0648\u0631 \u0645\u0633\u0626\u0644\u06D2 \u06A9\u0627 \u0630\u06A9\u0631 \u0634\u0631\u0648\u0639 \u06A9\u06CC\u0627 \u062A\u06BE\u0627\u06D4 \u0628\u0631\u0627\u06C1 \u06A9\u0631\u0645 \u0628\u062A\u0627\u0626\u06CC\u06BA \u06A9\u06C1 \u0645\u0632\u06CC\u062F \u06A9\u0633 \u0686\u06CC\u0632 \u06A9\u06CC \u0645\u0631\u0645\u062A \u06CC\u0627 \u062A\u0648\u062C\u06C1 \u062F\u0631\u06A9\u0627\u0631 \u06C1\u06D2\u06D4",
    romanUrdu: "Aap ne aik aur maslay ka zikr shuru kiya tha. Meharbani karke wazeh karein ke doosra masla kya hai."
  }
};
var DESCRIBE_ISSUE2 = {
  id: "describe_issue",
  kind: "details",
  prompt: {
    en: "Please describe the specific public-service fault, including any separate problem that still needs to be fixed.",
    ur: "\u0628\u0631\u0627\u06C1 \u06A9\u0631\u0645 \u0633\u0631\u06A9\u0627\u0631\u06CC \u0633\u06C1\u0648\u0644\u062A \u06A9\u0627 \u0627\u0635\u0644 \u0645\u0633\u0626\u0644\u06C1 \u0627\u0648\u0631 \u06A9\u0648\u0626\u06CC \u0627\u0644\u06AF \u0645\u0633\u0626\u0644\u06C1 \u062C\u0633 \u06A9\u06CC \u0645\u0631\u0645\u062A \u0636\u0631\u0648\u0631\u06CC \u06C1\u06D2 \u0648\u0627\u0636\u062D \u06A9\u0631\u06CC\u06BA\u06D4",
    romanUrdu: "Meharbani karke public service ka asal masla aur koi alag fault jo abhi theek karna hai wazeh karein."
  }
};
function buildLandmarkQuestion2(dept) {
  const deptUpper = dept.toUpperCase();
  return {
    id: "landmark_infrastructure_relation",
    kind: "choice",
    targetDept: dept,
    prompt: {
      en: `You mentioned a nearby ${deptUpper} asset. Is that infrastructure also damaged/faulty, or was it mentioned only as a nearby landmark?`,
      ur: `\u0622\u067E \u0646\u06D2 \u0642\u0631\u06CC\u0628\u06CC ${deptUpper} \u06A9\u0627 \u0630\u06A9\u0631 \u06A9\u06CC\u0627\u06D4 \u06A9\u06CC\u0627 \u0627\u0633 \u0645\u06CC\u06BA \u0628\u06BE\u06CC \u06A9\u0648\u0626\u06CC \u062E\u0631\u0627\u0628\u06CC \u06C1\u06D2\u060C \u06CC\u0627 \u06CC\u06C1 \u0635\u0631\u0641 \u0642\u0631\u06CC\u0628\u06CC \u0646\u0634\u0627\u0646/\u067E\u062A\u06D2 \u06A9\u06D2 \u0637\u0648\u0631 \u067E\u0631 \u0628\u062A\u0627\u06CC\u0627 \u06AF\u06CC\u0627 \u062A\u06BE\u0627\u061F`,
      romanUrdu: `Aap ne qareebi ${deptUpper} ka zikr kiya. Kya us mein bhi kharabi hai, ya sirf location nishani ke tor par bataya gaya tha?`
    },
    options: [
      {
        value: "landmark_only",
        label: {
          en: "Mentioned only as a landmark / location reference; not damaged",
          ur: "\u0635\u0631\u0641 \u067E\u062A\u06D2/\u0646\u0634\u0627\u0646 \u06A9\u06D2 \u0637\u0648\u0631 \u067E\u0631 \u0628\u062A\u0627\u06CC\u0627 \u06AF\u06CC\u0627\u061B \u06A9\u0648\u0626\u06CC \u062E\u0631\u0627\u0628\u06CC \u0646\u06C1\u06CC\u06BA",
          romanUrdu: "Sirf location reference ke tor par bataya; koi kharabi nahi"
        }
      },
      {
        value: "asset_also_defective",
        label: {
          en: "That asset is also damaged and requires department repair",
          ur: "\u0627\u0633 \u0645\u06CC\u06BA \u0628\u06BE\u06CC \u062E\u0631\u0627\u0628\u06CC \u06C1\u06D2 \u0627\u0648\u0631 \u0645\u062D\u06A9\u0645\u06C1 \u06A9\u06CC \u0645\u0631\u0645\u062A \u062F\u0631\u06A9\u0627\u0631 \u06C1\u06D2",
          romanUrdu: "Is mein bhi kharabi hai aur department ki repair chahiye"
        }
      },
      {
        value: "unsure",
        label: {
          en: "I am not sure",
          ur: "\u0645\u062C\u06BE\u06D2 \u06CC\u0642\u06CC\u0646 \u0646\u06C1\u06CC\u06BA",
          romanUrdu: "Mujhe yaqeen nahi"
        }
      }
    ]
  };
}
function buildHistoricalQuestion2(dept) {
  const deptUpper = dept.toUpperCase();
  return {
    id: "resolved_historical_relation",
    kind: "choice",
    targetDept: dept,
    prompt: {
      en: `You mentioned a past issue concerning ${deptUpper}. Is that issue already resolved/repaired, or does it still require active repair?`,
      ur: `\u0622\u067E \u0646\u06D2 ${deptUpper} \u06A9\u06D2 \u0645\u0633\u0626\u0644\u06D2 \u06A9\u0627 \u0630\u06A9\u0631 \u06A9\u06CC\u0627\u06D4 \u06A9\u06CC\u0627 \u0648\u06C1 \u067E\u06C1\u0644\u06D2 \u06C1\u06CC \u0679\u06BE\u06CC\u06A9 \u06C1\u0648 \u0686\u06A9\u0627 \u06C1\u06D2\u060C \u06CC\u0627 \u0627\u0628 \u0628\u06BE\u06CC \u0645\u0631\u0645\u062A \u062F\u0631\u06A9\u0627\u0631 \u06C1\u06D2\u061F`,
      romanUrdu: `Aap ne ${deptUpper} ke maslay ka zikr kiya. Kya wo pehle hi theek ho chuka hai, ya abhi bhi repair ki zaroorat hai?`
    },
    options: [
      {
        value: "already_resolved",
        label: {
          en: "Already resolved / repaired; no current action needed",
          ur: "\u067E\u06C1\u0644\u06D2 \u06C1\u06CC \u062D\u0644/\u0645\u0631\u0645\u062A \u06C1\u0648 \u0686\u06A9\u0627 \u06C1\u06D2\u061B \u0627\u0628 \u0645\u0632\u06CC\u062F \u06A9\u0627\u0631\u0631\u0648\u0627\u0626\u06CC \u06A9\u06CC \u0636\u0631\u0648\u0631\u062A \u0646\u06C1\u06CC\u06BA",
          romanUrdu: "Pehle hi theek ho chuka hai; ab action ki zaroorat nahi"
        }
      },
      {
        value: "still_unresolved",
        label: {
          en: "Still unresolved; active department repair is needed",
          ur: "\u0627\u0628 \u0628\u06BE\u06CC \u062E\u0631\u0627\u0628 \u06C1\u06D2\u061B \u0645\u062D\u06A9\u0645\u06C1 \u06A9\u06CC \u0645\u0631\u0645\u062A \u062F\u0631\u06A9\u0627\u0631 \u06C1\u06D2",
          romanUrdu: "Abhi bhi kharab hai; active repair ki zaroorat hai"
        }
      },
      {
        value: "unsure",
        label: {
          en: "I am not sure",
          ur: "\u0645\u062C\u06BE\u06D2 \u06CC\u0642\u06CC\u0646 \u0646\u06C1\u06CC\u06BA",
          romanUrdu: "Mujhe yaqeen nahi"
        }
      }
    ]
  };
}
function ambiguousWaterPower2(text, prediction) {
  if (!prediction.ruleSelectedDepartments?.includes("kelectric") && !prediction.departments.includes("kelectric")) {
    return false;
  }
  const normalized = normalizeRomanUrduText2(text);
  const symptom = /\b(?:pani|water)\s+(?:bhi\s+)?(?:nahi\s+aa\s+rah[ai]|band\s+hai|gayab\s+hai)\b/i;
  if (!symptom.test(normalized)) return false;
  const independent = /\b(?:pani\s+ki\s+(?:pipe|pipeline|line)|water\s+(?:pipe|pipeline|main)|gutter|sewer|sewage|manhole)\b/i;
  const separate = /\b(?:alag\s+se|doosra\s+masla|doosri\s+gali\s+mein)\s+(?:pani|water)\b/i;
  const clearCause = /\b(?:bijli|light|power)\b[^.!?;]{0,90}\b(?:wajah\s+se|jis\s+se)\b[^.!?;]{0,60}\b(?:motor|pump)\b/i;
  return !independent.test(normalized) && !separate.test(normalized) && !clearCause.test(normalized);
}
function ambiguousLandmarkAsset2(prediction) {
  for (const cand of prediction.issueCandidates) {
    if (cand.department && (cand.mention_type === "spatial_landmark" || cand.is_contextual_landmark) && !prediction.departments.includes(cand.department)) {
      if (/\b(?:safe|bilkul\s+safe)\b/i.test(cand.normalized_text || cand.span_text)) {
        continue;
      }
      return cand.department;
    }
  }
  return null;
}
function ambiguousResolvedHistorical2(prediction) {
  for (const cand of prediction.issueCandidates) {
    if (cand.department && cand.is_historical_or_resolved && !prediction.departments.includes(cand.department)) {
      return cand.department;
    }
  }
  return null;
}
function ambiguousIncompleteSecondary2(text, prediction) {
  if (prediction.reviewReason === "INCOMPLETE_SECONDARY_ISSUE") return true;
  const normalized = normalizeRomanUrduText2(text);
  return /\b(?:aur\s+alag(?:\s+se)?|alag\s+se|doosra\s+masla(?:\s+ye\s+hai\s+ke)?|is\s+ke\s+ilawa|lekin|magar)\W*$/i.test(
    normalized
  );
}
function assessComplaintDraft2(text, artifact) {
  if (!text.trim()) return { state: "invalid", reason: "EMPTY" };
  if (words2(text) > MAX_WORDS2) return { state: "invalid", reason: "WORD_LIMIT" };
  const prediction = classifyV11RelationAware2(text, artifact);
  if (prediction.reviewReason === "OUT_OF_SCOPE") {
    return { state: "review", reason: "OUT_OF_SCOPE", prediction };
  }
  if (ambiguousWaterPower2(text, prediction)) {
    return { state: "ask", question: WATER_POWER2, prediction };
  }
  if (ambiguousIncompleteSecondary2(text, prediction)) {
    return { state: "ask", question: INCOMPLETE_SECONDARY2, prediction };
  }
  const landmarkDept = ambiguousLandmarkAsset2(prediction);
  if (landmarkDept) {
    return { state: "ask", question: buildLandmarkQuestion2(landmarkDept), prediction };
  }
  const historicalDept = ambiguousResolvedHistorical2(prediction);
  if (historicalDept) {
    return { state: "ask", question: buildHistoricalQuestion2(historicalDept), prediction };
  }
  if (prediction.departments.length === 0 && prediction.needsReview) {
    return { state: "ask", question: DESCRIBE_ISSUE2, prediction };
  }
  if (prediction.needsReview) {
    return { state: "review", reason: prediction.reviewReason || "UNCERTAIN_DEFECT", prediction };
  }
  return { state: "ready", departments: [...prediction.departments], prediction };
}

// research/scar/comparison/archive/tools/ai_factory/run007/v30_1-routing-guard.ts
var allowed = /* @__PURE__ */ new Set(["kelectric", "kwsc", "ssgc", "kmc", "sswmb", "sbca"]);
var signals = [
  ["kelectric", /\b(?:bijli|bijlee|bejli|bigli|bjli|bjl|electricity|k[\s-]?electric|power\s*(?:outage|supply|cut)|light|voltage|transform(?:er|r)|trnsfrmr|feeder|load\s*shedding|taar|wire|khamba|current|sparking)\b/i],
  ["kwsc", /\b(?:paani|pani|pni|water|kw&?sc|sewer(?:age)?|sewage|gutter|gatar|gutar|gutr|manhole|tanki|water\s*board|drinking\s*water)\b/i],
  ["ssgc", /\b(?:gas|gass|gaas|gss|ssgc|sui\s*gas|chulh[aeo]|choolh[aeo]|chula|stove|gas\s*meter|regulator)\b/i],
  // A named road alone is usually the location of another complaint.
  ["kmc", /\b(?:potholes?|khadd[aeoy]|khadday|gaddh?[aeoy]|gaddhay|street\s*lights?|footpath|foot\s*path|flyover|underpass|barsati\s*nal[ae]|stormwater|asphalt|(?:road|sarak|sadak|srk|sark|bridge|pul)\s+(?:bhi\s+|bilkul\s+|ka\s+|ki\s+|bohot\s+|bht\s+|pur[ia]\s+|ab\s+|se\s+){0,4}(?:toot\w*|tut\w*|toti|kharab|khrab|damage\w*|dhans\w*|repair|block\w*|gaddh?\w*|khadd\w*|unsafe|crack\w*)|(?:road|sarak|sadak|srk|sark)\s+(?:par|pe|per|mein|me)\s+(?:bohot\s+|bht\s+|bare?\s+|gehre?\s+|kai\s+|bade?\s+|itne\s+|bohat\s+){0,5}(?:gaddh?\w*|khadd\w*|potholes?))\b/i],
  ["sswmb", /\b(?:kachr[aeoy]|kachray|kachrey|kooda|kuda|kura|garbage|trash|waste|sswmb|dust\s*bin|dumpster|dumper|murda\s*janwar|dead\s*animal|safai\s*(?:wala|wal[ae]|gari|gaari|staff)|sweeper|kachra\s*kundi)\b/i],
  ["sbca", /\b(?:sbca|building|bldng|bldg|imarat|emarat|plaza|construction|illegal\s*(?:construction|building|floor)|chhat|roof|deewar|diwar|wall|daraar|darar|draren|cracks?|girne\s*wali)\b/i]
];
function canonicalize(input) {
  return input.normalize("NFKC").toLowerCase().replace(/\b(bijli|bijlee|bejli|bigli|bjl|gas|gass|pani|paani|pni|kachra)(nahi|nhi|nai|ni|band|gayab)\b/g, "$1 $2").replace(/\b(road|sarak|sadak|gutter|transformer|building|imarat)(kharab|khrab|toot|choke|leak)\b/g, "$1 $2").replace(/\b(aur|bhi|alag)(bijli|gas|pani|paani|kachra|road|gutter|building)\b/g, "$1 $2").replace(/\b(street)\s*light\b/g, "streetlight");
}
function applyV30_1RoutingGuard(rawText, classifierDepartments, clarificationDetails) {
  const selected = [...new Set(classifierDepartments.filter((d) => typeof d === "string" && allowed.has(d)))];
  const invalid = classifierDepartments.some((d) => typeof d !== "string" || !allowed.has(d));
  const text = canonicalize(rawText + (clarificationDetails ? "\n" + clarificationDetails : ""));
  const evidence = new Set(selected);
  for (const [department, pattern] of signals) {
    const projection = department === "kelectric" ? text.replace(/\bstreetlights?\b/g, " ") : department === "kmc" ? text.replace(/\bstreetlights?\b/g, "street lights") : text;
    if (pattern.test(projection)) evidence.add(department);
  }
  const explicitCount = /\b(?:teen|3|char|chaar|4|paanch|5|chhe|6)\s+(?:(?:alag|mukhtalif|bare|baray|independent|separate)\s+){0,3}(?:masl[aeoy]|maslay|shikayat(?:ain|en)?|issues?|problems?|faults?|nuqs)\b/i.test(text);
  const reason = invalid ? "INVALID_CLASSIFIER_OUTPUT" : evidence.size > 2 ? "THREE_OR_MORE_POSSIBLE_DOMAINS" : explicitCount ? "MULTIPLE_ISSUES_DECLARED" : null;
  const hold = reason !== null;
  return {
    hold,
    reason,
    selectedDepartments: selected,
    reviewCandidates: [...evidence].sort(),
    autoDepartments: hold ? [] : selected
  };
}

// research/scar/comparison/archive/tools/ai_factory/run007/run010-policy.mjs
var causal = /\b(?:jis\s+(?:ki|ke|se)|iski\s+wajah|is\s+ki\s+wajah|us\s+ki\s+wajah|ki\s+wajah\s+se|ke\s+bais|is\s+liye|isliye|natije\s+mein|due\s+to|because\s+of|as\s+a\s+result)\b/i;
var explicitIndependent = /\b(?:alag\s+se|doosr[aei]\s+(?:masl[ae]|issue|problem|shikayat)|teesr[aei]\s+(?:masl[ae]|issue|problem|shikayat)|is\s*ke\s*ilawa|iske\s+ilawa|separate|independent|in\s+addition)\b/i;
var localFault = /\b(?:band|ghayab|gayab|ghaib|kharab|khrab|toot\w*|tut\w*|phat\w*|leak\w*|chok\w*|jam|overflow|risao|daraar|darar|damage\w*|gir\w*|jal\w*|bujh\w*|nahi|nhi|nai|kam|illegal|baghair|jama|latak\w*|ukhar\w*|dhans\w*)\b/i;
var contextOnly = /\b(?:theek\s+(?:hai|hy|he|hain)|koi\s+(?:masla|issue|nuqs|problem)\s+nahi|sirf\s+(?:naam|hawala)|pehle\s+hi\s+(?:theek|hal|uth)|pata\s+nahi|maloom\s+nahi|shayad|mumkin\s+hai)\b/i;
var roadFault = /\b(?:potholes?|khadd\w*|gaddh?\w*|(?:sarak|sadak|road|footpath|pul)\s+(?:(?:bhi|bilkul|ka|ki|se|bohat|bht|par|pe|mein|me)\s+){0,4}(?:toot\w*|tut\w*|phat\w*|damage\w*|dhans\w*|ukhar\w*|kharab|khrab|crack\w*))\b/i;
var waterFault = /\b(?:gutter|gatar|sewer\w*|manhole|(?:main|public|sarkari|supply)\s+(?:water\s+)?(?:pipe|line)|pani\s+ki\s+supply|nal\s+(?:mein|se))\b/i;
var domainMotor = /\b(?:motor|pump|tanki)\b/i;
var surfaceSymptom = /\b(?:traffic|jama|geeli|wet|beh\s+raha|beh\s+rahi|gari\w*\s+phans)\b/i;
function split(text, broad) {
  const basic = segmentSpansWithOffsets2(text).map((x) => x[2].trim());
  return (broad ? basic.flatMap((x) => x.split(/\s+(?:aur|or|plus|and)\s+|,\s*/i)) : basic).map((x) => x.trim()).filter((x) => x.split(/\s+/).length >= 3).slice(0, 12);
}
function evaluatePolicy(text, model, config = {}) {
  const u = assessComplaintDraft2(text, model);
  if (u.state === "invalid") return { predicted: [], review: true };
  let predicted = [...u.state === "ready" ? u.departments : u.prediction.departments];
  const original = new Set(predicted);
  const excluded = new Set(u.prediction.suppressedDepartments ?? []);
  const originalGuard = applyV30_1RoutingGuard(text, predicted);
  const norm = normalizeRomanUrduText2(text);
  const hasCause = causal.test(norm);
  const hasIndependent = explicitIndependent.test(norm);
  const candidates = /* @__PURE__ */ new Map();
  if (config.clause && !hasCause && u.prediction.reviewReason !== "OUT_OF_SCOPE") {
    for (const span of split(text, config.clause === "broad")) {
      const n = normalizeRomanUrduText2(span);
      if (!localFault.test(n) || contextOnly.test(n)) continue;
      const v = assessComplaintDraft2(span, model);
      if (v.state !== "ready" || v.departments.length !== 1) continue;
      const d = v.departments[0];
      if (excluded.has(d)) continue;
      const p = v.prediction.rawProbabilities?.[d] ?? 0;
      const grounded = v.prediction.ruleSelectedDepartments?.includes(d) ?? false;
      if (grounded || p >= config.minProb) candidates.set(d, Math.max(candidates.get(d) ?? 0, p));
    }
    if (candidates.size >= 2) {
      predicted = [.../* @__PURE__ */ new Set([...predicted, ...candidates.keys()])].sort();
    }
  }
  if (config.causal && hasCause && !hasIndependent) {
    if (predicted.includes("kelectric") && predicted.includes("kwsc") && domainMotor.test(norm) && !waterFault.test(norm)) predicted = predicted.filter((d) => d !== "kwsc");
    if (predicted.includes("kwsc") && predicted.includes("kmc") && surfaceSymptom.test(norm) && !roadFault.test(norm)) predicted = predicted.filter((d) => d !== "kmc");
  }
  const guard = applyV30_1RoutingGuard(text, predicted);
  let review = u.state !== "ready" || u.prediction.needsReview || !predicted.length || predicted.length > 2 || originalGuard.hold || guard.hold;
  const raw = u.prediction.rawProbabilities ?? {};
  const third = Object.values(raw).filter(Number.isFinite).sort((a, b) => b - a)[2] ?? 0;
  if (config.third != null && third >= config.third) review = true;
  if (config.holdAdded && predicted.some((d) => !original.has(d))) review = true;
  return { predicted, review };
}

// research/scar/comparison/compare.ts
var configs = [
  { id: "run004", name: "Run004", file: "run004.json", engine: "Shared V11 engine" },
  { id: "run006", name: "Run006", file: "run006.json", engine: "Shared V11 engine" },
  { id: "run007", name: "Run007", file: "run007.json", engine: "Historical Run010 evaluation policy (reference)", policy: {} },
  { id: "run009", name: "Run009", file: "run009.json", engine: "Historical Run010 evaluation policy (reference)", policy: {} },
  { id: "run010", name: "Run010", file: "run009.json", engine: "Historical selected Run010 policy", policy: "selected" }
];
var descriptions = configs.map(({ id, name, engine }) => ({ id, name, engine }));
async function loadModels(base = "./") {
  const files = [...new Set(configs.map((x) => x.file)), "run010-policy.json"];
  const models = Object.fromEntries(await Promise.all(files.map(async (name) => {
    const r = await fetch(base + "models/" + name);
    if (!r.ok) throw Error(name + " unavailable (" + r.status + ")");
    return [name, await r.json()];
  })));
  return models;
}
function compare(text, models) {
  return configs.map((c) => {
    const start = performance.now();
    try {
      const artifact = models[c.file];
      if (!artifact) throw Error("Archived weights unavailable");
      const u = (c.policy === void 0 ? assessComplaintDraft : assessComplaintDraft2)(text, artifact);
      const p = u.prediction;
      let predicted = u.state === "ready" ? u.departments : p?.departments ?? [];
      let review = u.state !== "ready" || !predicted.length;
      if (c.policy !== void 0) {
        const r = evaluatePolicy(text, artifact, c.policy === "selected" ? models["run010-policy.json"] : c.policy);
        predicted = r.predicted;
        review = r.review;
      }
      return { id: c.id, name: c.name, engine: c.engine, predicted: [...predicted], route: review ? [] : [...predicted], review, state: u.state, reason: u.reason ?? u.question?.id ?? p?.reviewReason ?? null, scores: p?.rawProbabilities ?? {}, ms: performance.now() - start };
    } catch (e) {
      return { id: c.id, name: c.name, error: String(e), ms: performance.now() - start };
    }
  });
}
export {
  compare,
  descriptions,
  loadModels
};
