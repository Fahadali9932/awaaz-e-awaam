/** Additional compositional normalization. Preserve V5 as immutable baseline.
 * Rule order protects polarity and discourse connectors before lexical changes.
 * No complaint text is persisted by the engine. */
import {normalizeV5} from "../decision_v5/concepts.ts";
type Rule=[RegExp,string];
const pre:Rule[]=[
 [/بارش\s+کے\s+پانی\s+(?:کا|کے|کی)\s+(?:بلدیاتی\s+)?نال[اہے]/gu," stormwater drain "],
 [/اسی\s+(?:تعمیر|کچرے|کوڑے|رساؤ|خرابی)\s+(?:کے\s+باعث|کی\s+وجہ\s+سے|کے\s+سبب)/gu," consequently "],
 [/عوامی\s+پیدل\s+راستے\s+کے\s+پاس/gu," near public walkway "],
 [/\b(?:public\s+(?:walkway|footpath|road))\s+ke\s+paas\b/giu," near public walkway "],
 [/\b(?:has\s+fallen\s+away|fallen\s+off|fallen\s+away|has\s+fallen\s+down)\b/giu," damaged "],
 [/\b(?:smells|smelling)\b/giu," smell "],
 [/\b(?:pressure\s+(?:repeatedly\s+)?drops?|pressure\s+falls?)\b/giu," pressure low "],
 [/\b(?:stove\s+flame|gas\s+flame)\s+(?:goes\s+out|dies\s+out)\b/giu," gas flame extinguished "],
 [/\b(?:waste\s+our\s+time|waste\s+my\s+time|wasting\s+our\s+time)\b/giu," delay us "],
 [/\b(?:has\s+not\s+been\s+cleared|not\s+been\s+cleared|not\s+cleared)\b/giu," not collected "],
 [/\b(?:not\s+yet\s+repaired|repair\s+(?:is\s+)?not\s+completed|repair\s+not\s+complete)\b/giu," repair not completed "],
 [/\b(?:carriageway)\b/giu," road "],
 [/دوسری\s+شکایت\s+(?:یہ\s+ہے\s+کہ)?|دوسرا\s+(?:مسئلہ|شکایت)\s+(?:یہ\s+ہے\s+کہ)?|اور\s+دوسری\s+طرف|اس\s+کا\s+پہلے\s+مسئلے\s+سے\s+کوئی\s+تعلق\s+نہیں|ساتھ\s+ہی/gu," separately "],
 [/اس\s+کے\s+نتیج[ےہ]\s+میں|جس\s+کے\s+نتیج[ےہ]\s+میں|اسی\s+بند\s+راستے\s+کے\s+باعث/gu," consequently "],
 [/لوگوں\s+سے\s+سنا\s+ہے\s+کہ|خود\s+نہیں\s+دیکھا|خود\s+تصدیق\s+نہیں\s+کی/gu," uncertain "],
 [/لوگ\s+کہہ\s+رہے\s+تھے\s+کہ/gu," it is not true that "], // only with explicit false-report suffix, see guard below
 [/میں\s+یہ\s+نہیں\s+کہہ\s+رہا\s+کہ/gu," it is not true that "],
 [/یہ\s+خبر\s+غلط\s+ہے|یہ\s+افواہ\s+غلط\s+ہے/gu," claim is false "],
 [/کل\s+تک/gu," previously "],
 [/آج\s+مسئلہ\s+حل\s+ہو\s+گیا\s+ہے|اب\s+مسئلہ\s+حل\s+ہو\s+گیا\s+ہے/gu," repair completed "],
 [/پینے\s+کے\s+پانی/gu," drinking water "],
 [/بھورا\s+پانی|مٹیالا\s+پانی/gu," dirty water "],
 [/سوراخ/gu," hole defect "],
 [/پانی\s+ضائع\s+ہو\s+رہا\s+ہے|پانی\s+بہہ\s+رہا\s+ہے/gu," water leak "],
 [/واپس\s+آ\s+رہا\s+ہے|واپس\s+آ\s+رہی\s+ہے|واپس\s+جا\s+رہا\s+ہے/gu," backflow "],
 [/بند\s+نہیں\s+ہوتا/gu," valve fault "],
 [/نہیں\s+پہنچ(?:ا|ی|تا|تی|ے)/gu," not arrived "],
 [/فیوز\s+بار\s+بار\s+اڑ\s+جاتا\s+ہے|فیوز\s+اڑ\s+گیا/gu," fuse burned "],
 [/موصلیت\s+اتر\s+گئی/gu," insulation removed "],
 [/کھنچ\s+گئے/gu," strained "],
 [/سوراخ|شگاف/gu," crack "],
 [/پیدل\s+راستے\s+کا\s+سگنل|پیدل\s+گزرگاہ\s+کا\s+سگنل/gu," pedestrian crossing signal "],
 [/ٹائلیں\s+اکھڑ\s+گئی\s+ہیں/gu," paving damaged "],
 [/اسفالٹ\s+اکھڑ\s+گئی/gu," asphalt damaged "],
 [/حفاظتی\s+ستون\s+اکھڑ\s+گئے/gu," bollards damaged "],
 [/مٹی\s+سے\s+جام/gu," blocked "],
 [/سیٹی\s+کی\s+آواز/gu," hissing "],
 [/زنگ\s+لگنے\s+سے\s+پھٹ/gu," corrosion burst "],
 [/گھریلو\s+کچرا/gu," household garbage "],
 [/نہیں\s+اٹھایا\s+گیا|نہیں\s+اٹھائی\s+گئی/gu," not collected "],
 [/نہیں\s+پہنچی/gu," not arrived "],
 [/دراڑ\s+بڑھتی\s+جا\s+رہی\s+ہے/gu," crack widening "],
 [/بغیر\s+منظوری|بغیر\s+اجازت/gu," unauthorized "],
 [/سیل\s+شدہ/gu," sealed "],
 [/تعمیر\s+شروع\s+کر\s+دی/gu," construction resumed "],
 [/\b(?:doosr[aiy]|dusr[aiy])\s+(?:shikayat|issue|problem|masla)\s*(?:yeh?\s+hai\s*(?:ke)?)?\b/giu," separately "],
 [/\b(?:is\s+ka\s+pehle\s+maslay\s+se\s+koi\s+talluq\s+nahi|this\s+is\s+unrelated\s+to\s+the\s+first\s+problem|aur\s+doosri\s+taraf|also\s*,?\s+in\s+another\s+part\s+of\s+the\s+area)\b/giu," separately "],
 [/\b(?:is\s+ke\s+natijay\s+mein|jis\s+ke\s+natijay\s+mein|as\s+a\s+direct\s+consequence)\b/giu," consequently "],
 [/\b(?:is\s+band\s+raaste\s+ki\s+wajah\s+se|isi\s+construction\s+ki\s+wajah\s+se|is\s+kachray\s+ki\s+wajah\s+se)\b/giu," consequently "],
 [/\b(?:logon\s+se\s+suna\s+hai\s+ke|khud\s+nahi\s+dekha|i\s+have\s+only\s+heard\s+that|i\s+have\s+not\s+seen\s+it\s+myself)\b/giu," uncertain "],
 [/\b(?:log\s+keh\s+rahe\s+thay\s+ke)\b/giu," people claimed that "],
 [/\b(?:afwah\s+ghalat\s+hai|yeh?\s+khabar\s+ghalat\s+hai)\b/giu," claim is false "],
 [/\b(?:aaj\s+masla\s+hal\s+ho\s+gaya\s+hai|issue\s+has\s+now\s+been\s+resolved|it\s+is\s+now\s+normal)\b/giu," repair completed "],
 [/\b(?:pani\s+zaya\s+ho\s+raha|pani\s+beh\s+raha|wasting\s+drinking.water|water\s+keeps\s+flowing)\b/giu," water leak "],
 [/\b(?:bhoora|brown|muddy)\s+(?:pani|water)\b/giu," dirty water "],
 [/\b(?:suraakh|hole\s+in\s+the)\b/giu," crack "],
 [/\b(?:band\s+nahi\s+hota|cannot\s+be\s+shut)\b/giu," valve fault "],
 [/\b(?:nahi\s+pohanch\w*|nahi\s+ponch\w*|has\s+not\s+reached)\b/giu," not arrived "],
 [/\b(?:urr|ur|blows?)\s+(?:jata|jataa|gaya|out)\b/giu," burned "],
 [/\b(?:fuse\s+repeatedly\s+blows|fuse\s+baar\s+baar\s+urr\s+jata)\b/giu," fuse burned "],
 [/\b(?:bijli\s+ki\s+supply\s+kat\s+jati|supply\s+kat\s+jati)\b/giu," electricity stopped "],
 [/\b(?:chh?ingari|chingarian)\b/giu," sparks "],
 [/\b(?:seeti\s+ki\s+awaz|hiss(?:ing)?)\b/giu," hiss "],
 [/\b(?:insulation\s+utar\s+gayi|insulation\s+has\s+peeled\s+off)\b/giu," insulation removed "],
 [/\b(?:zang\s+lagne\s+se\s+phat|corroded)\b/giu," corrosion burst "],
 [/\b(?:mara\s+hua\s+janwar|dead\s+animal)\b/giu," garbage carcass "],
 [/\b(?:sadi\s+hui\s+sabzi|rotting\s+vegetable)\b/giu," rotting "],
 [/\b(?:uth\s+gaye|have\s+lifted|uprooted)\b/giu," damaged "],
 [/\b(?:not\s+being\s+emptied|khaali\s+nahi\s+kiye\s+ja\s+rahe)\b/giu," not collected "],
 [/\b(?:wapis|wapas)\s+(?:ghar\w*\s+ki\s+taraf\s+)?aa\s+rah[aei]\b/giu," backflow "],
 [/\b(?:khod\s+raha|deepening)\b/giu," excavation "],
 [/\b(?:construction\s+has\s+resumed|dobara\s+construction\s+shuru\s+kar\s+di)\b/giu," construction resumed "],
];
const post:Rule[]=[
 [/\b(?:separately\s*[,،]?\s*){2,}/giu," separately "],
 [/\b(?:and\s+)?separately\s+(?:and\s+)?separately\b/giu," separately "],
 [/\b(?:water\s+utility|water)\s+utility\s+wire\b/giu," water pipe "],
 [/\b(?:pavement|public\s+walkway)\s+slabs?\b/giu," footpath "],
 [/\b(?:electricity\s+meter|electric\s+meter)\s+reading\b/giu," electricity meter reading "],
 [/\b(?:sewer\s+line|sanitary\s+sewer)\b/giu," sewer "],
 [/\b(?:power\s+surge|voltage\s+surges?)\b/giu," voltage high "],
 [/\b(?:service\s+has\s+been\s+missing|service\s+has\s+been\s+absent)\b/giu," service stopped "],
 [/\b(?:barh\s+jata|barh\s+rahi|barhta|barh\s+gaya)\b/giu," high "],
 [/\b(?:khula\s+reh\s+gaya|khulay|left\s+exposed)\b/giu," exposed "],
 [/\b(?:missing\s+fault|incorrect\s+recording)\b/giu," incorrect "],
 [/\b(?:not\s+arrived\s+not\s+arrived)\b/giu," not arrived "],
];
export function normalizeV6(input:string):string{
 let s=input.normalize("NFKC").replace(/[\u0640\u064b-\u065f\u0670]/gu,"");
 // Quoted report is not a denial unless explicitly contradicted.
 for(const [p,r] of pre){
  if(r===" it is not true that "&&p.source.startsWith("لوگ")&&!/یہ\s+(?:خبر|افواہ)\s+غلط/u.test(s))continue;
  s=s.replace(p,r);
 }
 s=normalizeV5(s);
 for(const [p,r] of post)s=s.replace(p,r);
 return s.replace(/\s+/gu," ").trim();
}
