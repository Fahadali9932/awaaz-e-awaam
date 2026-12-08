/**
 * Evidence-only canonical concept projection. This is intentionally a bounded
 * vocabulary, not a claim to be a general translator or a multilingual LLM.
 * Preserve negation, completion, tense and causal markers before matching assets.
 */
import {normalizeRomanUrduText} from "../../supabase/functions/_shared/v11-engine.ts";
type Rule=[RegExp,string];
const urdu:Rule[]=[
 [/یہ\s+بات\s+(?:درست|صحیح)\s+نہیں\s+کہ/g,"it is not true that"],
 [/اب\s+یہ\s+مسئلہ\s+نہیں\s+کہ/g,"there is no current issue that"],
 [/(?:پہلے\s+یہ\s+مسئلہ\s+تھا\s+کہ|پرانی\s+شکایت\s+تھی\s+کہ)/g,"earlier issue was that"],
 [/مگر\s+وہ\s+اب\s+ٹھیک\s+ہو\s+چکا\s+ہے/g," but that issue has now been fixed"],
 [/(?:اور\s+الگ\s+مسئلہ\s+یہ\s+ہے|اس\s+کے\s+علاوہ|دوسرا\s+مسئلہ|ایک\s+اور\s+مسئلہ)/g," separately "],
 [/(?:اس\s+وجہ\s+سے|اس\s+سے|کی\s+وجہ\s+سے|کے\s+باعث)/g," as a result "],
 [/(?:سمجھ\s+نہیں\s+آ\s+رہا|معلوم\s+نہیں|پتہ\s+نہیں|پتا\s+نہیں)/g," pata nahi "],
 [/(?:نہیں\s+آ\s+رہا|نہیں\s+آ\s+رہی|نہیں\s+آتا)/g," nahi aa raha "],
 [/(?:نہیں\s+اٹھایا\s+گیا|نہیں\s+اٹھائی\s+گئی|نہیں\s+اٹھا)/g," nahi uthaya "],
 [/(?:نہیں\s+آئی|نہیں\s+آیا)/g," nahi aayi "],
 [/(?:ٹھیک\s+ہو\s+چکا\s+ہے|ٹھیک\s+ہو\s+گیا\s+ہے|مرمت\s+ہو\s+چکی\s+ہے)/g," theek ho gaya hai "],
 [/(?:غیر\s+قانونی|بغیر\s+اجازت|بغیر\s+منظوری)/g," illegal "],
 [/(?:بجلی\s+کا\s+میٹر|بجلی\s+کے\s+بل)/g," electric meter "],
 [/(?:بجلی|برق)/g," bijli "],[/ٹرانسفارمر/g," transformer "],[/وولٹیج/g," voltage "],[/فیڈر/g," feeder "],[/فیز/g," phase "],
 [/کھمب[اےے]/g," pole "],[/تار/g," wire "],[/کرنٹ/g," current "],
 [/(?:سڑک|شاہراہ)/g," road "],[/(?:گڑھ[اے]|کھڈ[اے])/g," pothole "],[/فٹ\s+پاتھ/g," footpath "],
 [/ٹائل[یںوں]*/g," tiles "],[/(?:سرکاری\s+بتی|اسٹریٹ\s+لائٹ|گلی\s+کی\s+بتی)/g," street lamp "],
 [/ٹریفک\s+سگنل/g," traffic signal "],[/پارک/g," park "],[/پل/g," bridge "],[/نال[اےی]/g," drain "],
 [/سیوریج/g," sewerage "],[/گٹر/g," gutter "],[/مین\s*ہول/g," manhole "],[/ڈھکن/g," cover "],
 [/پانی/g," pani "],[/نل/g," tap "],[/پائپ\s*لائن/g," pipeline "],[/پائپ/g," pipe "],[/سپلائی/g," supply "],
 [/والو/g," valve "],[/پریشر/g," pressure "],[/موٹر/g," motor "],[/پمپ/g," pump "],
 [/گیس/g," gas "],[/چولہ[اے]/g," chulha "],[/ریگولیٹر/g," regulator "],[/میٹر/g," meter "],
 [/(?:کوڑا\s*دان|کچرے\s*دان)/g," garbage bin "],[/(?:کچرا|کچرے|کوڑا|کوڑے|ردی)/g," garbage "],
 [/صفائی/g," cleaning "],[/گاڑی/g," truck "],[/مرا\s+ہوا\s+جانور/g," dead animal "],[/مردہ\s+جانور/g," dead animal "],
 [/فرنیچر/g," furniture "],[/ڈھیر/g," pile "],[/بدبو(?:دار)?/g," badboo "],[/دھواں/g," smoke "],
 [/(?:عمارت|بلڈنگ)/g," building "],[/تعمیر/g," construction "],[/منزل/g," floor "],[/ستون/g," pillar "],
 [/دراڑ/g," crack "],[/بالکونی/g," balcony "],[/دیوار/g," wall "],[/بنیاد/g," foundation "],[/کھدائی/g," excavation "],
 [/نقش[اہے]/g," plans "],[/منظور\s+شدہ/g," approved "],[/غیر\s+محفوظ/g," unsafe "],
 [/گندا/g," dirty "],[/کالا/g," black "],[/غائب/g," missing "],[/خراب/g," kharab "],
 [/پھٹ/g," burst "],[/ٹوٹ/g," toot "],[/جل/g," jal "],[/لٹک/g," latak "],[/جھک/g," jhuk "],[/اکھڑ/g," ukhar "],
 [/گرنے/g," girne "],[/گر/g," gir "],[/بند/g," band "],[/ابل/g," ubal "],[/جام/g," jam "],
 [/کم/g," kam "],[/زیادہ/g," zyada "],[/بھر/g," bhar "],[/واپس/g," wapis "],[/نکل/g," nikal "],
 [/غلط/g," ghalat "],[/یونٹ/g," units "],[/ریڈنگ/g," reading "],[/بل/g," bill "],
 [/کاٹ/g," kaat "],[/اتار/g," utar "],[/اٹھا/g," utha "],[/نہیں/g," nahi "],[/ہے/g," hai "],[/ہیں/g," hain "],
 [/تھا/g," tha "],[/تھی/g," thi "],[/اب/g," ab "],[/پہلے/g," pehle "],[/اور/g," aur "],[/کیونکہ/g," kyun ke "],
 [/مگر/g," magar "],[/لیکن/g," lekin "],[/کے\s+پاس/g," ke paas "],[/کے\s+قریب/g," ke qareeb "],
 [/کے/g," ke "],[/کی/g," ki "],[/کا/g," ka "],[/میں/g," mein "],[/سے/g," se "],
];
const en:Rule[]=[
 [/\b(?:electric(?:ity|al)?|power)\s+(?:supply|network|service)\b/gi," bijli "],
 [/\b(?:electrical|electricity|power)\s+(?:meter|bill)\b/gi," electric meter "],
 [/\b(?:street\s+lamp|municipal\s+street\s+lamp|streetlight)\b/gi," street light "],
 [/\b(?:sidewalk|pavement\s+slabs?)\b/gi," footpath "],
 [/\b(?:water\s+distribution\s+main|water\s+supply\s+main|water\s+main)\b/gi," water pipeline "],
 [/\b(?:sewage|sewerage)\b/gi," sewer "],
 [/\b(?:natural\s+gas|piped\s+gas|cooking\s+gas)\b/gi," gas "],
 [/\b(?:refuse|solid\s+waste|rubbish|litter)\b/gi," garbage "],
 [/\b(?:waste|garbage)\s+(?:collection|pickup)\b/gi," garbage collection "],
 [/\b(?:storey|story|storeys|stories)\b/gi," floor "],
 [/\b(?:unauthorized|unapproved|unpermitted)\b/gi," illegal "],
 [/\b(?:malfunctioning|not\s+working|has\s+failed)\b/gi," kharab "],
 [/\b(?:disconnected|stopped|cut\s+off)\b/gi," band "],
 [/\b(?:burned\s+out|burnt\s+out)\b/gi," jal gaya "],
 [/\b(?:hanging\s+loose|dangling)\b/gi," latak raha "],
 [/\b(?:has\s+not\s+arrived|did\s+not\s+come)\b/gi," nahi aayi "],
 [/\b(?:not\s+been\s+removed|not\s+been\s+collected)\b/gi," nahi uthaya "],
 [/\b(?:piling\s+up|accumulating)\b/gi," jama "],
 [/\b(?:keeps\s+fluctuating|fluctuates)\b/gi," fluctuation "],
 [/\b(?:backing\s+up|backflow)\b/gi," backflow "],
 [/\b(?:strong\s+smell|odor|odour)\b/gi," badboo "],
 [/\b(?:leaning|tilted)\b/gi," jhuk gaya "],
 [/\b(?:incorrect|wrong)\b/gi," ghalat "],
];
export function canonicalize(text:string):string {
 let t=text.normalize("NFKC").replace(/[\u0640\u064b-\u065f\u0670]/gu,"").replace(/[\u200c\u200d]/gu," ");
 for(const [pattern,value] of urdu)t=t.replace(pattern,value);
 for(const [pattern,value] of en)t=t.replace(pattern,value);
 return normalizeRomanUrduText(t).replace(/\b(?:thik|thek)\b/g,"theek").replace(/\b(?:gya|gyi)\b/g,"gaya").replace(/\b(?:gatar|gutter)\b/g,"gutter").replace(/\b(?:imart|imaarat)\b/g,"imarat").replace(/\b(?:kachraa|kachray|kachre)\b/g,"kachra").replace(/\b(?:transfarmer|transfamer)\b/g,"transformer").replace(/\s+/gu," ").trim();
}
