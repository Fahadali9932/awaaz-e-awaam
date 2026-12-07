import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../../context/LanguageContext';
import { Button } from '../../../components/common/Button';
import {
  HelpCircle,
  ChevronDown,
  PenTool,
  Search,
} from 'lucide-react';

interface FaqItem {
  id: string;
  category: 'submission' | 'tracking' | 'routing' | 'privacy';
  questionEn: string;
  questionUr: string;
  answerEn: string;
  answerUr: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'submission',
    questionEn: 'What is Awaaz-e-Awam?',
    questionUr: 'آوازِ عوام کیا ہے؟',
    answerEn: "Awaaz-e-Awam is an independent academic civic complaint platform. It supports reports in Roman Urdu, Urdu and English, trained complaint classification, department-head review, officer assignment and progress tracking. It is not an official municipal service.",
    answerUr: "آوازِ عوام ایک آزاد تعلیمی شہری شکایتی پلیٹ فارم ہے۔ اس میں رومن اردو، اردو اور انگریزی میں شکایات، تربیت یافتہ درجہ بندی، محکمانہ سربراہ کا جائزہ، افسر کی تفویض اور پیش رفت کی نگرانی شامل ہیں۔ یہ سرکاری بلدیاتی سروس نہیں ہے۔",
  },
  {
    id: 'faq-2',
    category: 'submission',
    questionEn: 'How do I submit a complaint?',
    questionUr: 'میں شکایت کیسے درج کروں؟',
    answerEn: "Click \"Write Complaint\", enter your contact information, capture live evidence safely, and select Add location at the exact incident site. Choose automatic area identification or GPS only and confirm the location details if needed. Enter your required home address separately and describe the issue in up to 200 words. You can submit signed in or as a guest.",
    answerUr: "شکایت لکھیں پر کلک کریں، رابطے کی معلومات درج کریں، محفوظ طریقے سے براہ راست تصویر لیں اور مسئلے کی اصل جگہ پر مقام شامل کریں منتخب کریں۔ خودکار علاقہ شناخت یا صرف GPS منتخب کریں اور ضرورت پر مقام کی تفصیل کی تصدیق کریں۔ گھر کا لازمی پتہ الگ درج کریں اور مسئلہ ۲۰۰ الفاظ تک بیان کریں۔ اکاؤنٹ یا مہمان کے طور پر شکایت بھیج سکتے ہیں۔",
  },
  {
    id: 'faq-3',
    category: 'submission',
    questionEn: 'Do I need an account to submit a complaint?',
    questionUr: 'کیا شکایت درج کروانے کے لیے اکاؤنٹ بنانا لازمی ہے؟',
    answerEn: "No. Guest submission is supported. Save the private 24-digit tracking code shown on your receipt. An account lets you view your own complaint details and use eligible owner-only actions after ownership is established.",
    answerUr: "نہیں۔ مہمان کے طور پر شکایت درج کی جا سکتی ہے۔ رسید پر ملنے والا نجی ۲۴ ہندسی ٹریکنگ کوڈ محفوظ رکھیں۔ اکاؤنٹ کے ذریعے ملکیت کی تصدیق کے بعد اپنی شکایت کی تفصیل اور اہل نجی سہولیات استعمال کر سکتے ہیں۔",
  },
  {
    id: 'faq-4',
    category: 'tracking',
    questionEn: 'How do I track my complaint?',
    questionUr: 'میں اپنی شکایت کی پیش رفت کیسے دیکھ سکتا ہوں؟',
    answerEn: "Open \"Track Complaint\" and enter your private 24-digit tracking code. Guest tracking shows limited progress, confirmed departments and available work deadlines. Sign in to My Complaints to view your original complaint text and eligible owner-only actions. Guest complaints can be claimed by the verified owner through the supported claim flow.",
    answerUr: "شکایت ٹریک کریں پر اپنا نجی ۲۴ ہندسی کوڈ درج کریں۔ مہمان ٹریکنگ میں محدود پیش رفت، تصدیق شدہ محکمے اور دستیاب آخری وقت دکھتے ہیں۔ اصل متن اور اہل نجی سہولیات کے لیے لاگ ان کر کے میری شکایات دیکھیں۔ تصدیق شدہ مالک دستیاب طریقے سے مہمان شکایت اپنے اکاؤنٹ سے منسلک کر سکتا ہے۔",
  },
  {
    id: 'faq-5',
    category: 'tracking',
    questionEn: 'What is my tracking number?',
    questionUr: 'ٹریکنگ نمبر کیا ہوتا ہے؟',
    answerEn: "Your tracking number is a private 24-digit code issued after successful submission. Treat it like a password: anyone who has it may be able to see the limited guest tracking information, but not your original complaint text or private contact details.",
    answerUr: "ٹریکنگ نمبر کامیاب اندراج پر ملنے والا نجی ۲۴ ہندسی کوڈ ہے۔ اسے پاس ورڈ کی طرح محفوظ رکھیں۔ کوڈ رکھنے والا محدود مہمان ٹریکنگ دیکھ سکتا ہے لیکن اصل متن یا نجی رابطہ معلومات نہیں۔",
  },
  {
    id: 'faq-6',
    category: 'tracking',
    questionEn: 'What should I do if I lose my tracking number?',
    questionUr: 'اگر میرا ٹریکنگ نمبر کھو جائے تو کیا کروں؟',
    answerEn: "If you submitted while signed in, check \"My Complaints\". For a guest report, keep the receipt and tracking code safe; there is no public recovery or lookup by your name or phone number.",
    answerUr: "اگر اکاؤنٹ کے ذریعے شکایت درج کی تھی تو میری شکایات دیکھیں۔ مہمان شکایت کی رسید اور کوڈ محفوظ رکھیں؛ نام یا فون نمبر سے عوامی بازیابی یا تلاش دستیاب نہیں۔",
  },
  {
    id: 'faq-7',
    category: 'routing',
    questionEn: 'How is my complaint assigned to a department?',
    questionUr: 'میری شکایت کسی محکمے کو کیسے تفویض ہوتی ہے؟',
    answerEn: "The trained classifier identifies municipal issues and proposes routing among six configured categories: KMC, KW&SC, K-Electric, SSGC, SSWMB and SBCA. It can make mistakes; uncertain cases may need human review before routing.",
    answerUr: "تربیت یافتہ ماڈل بلدیاتی مسائل کی شناخت کر کے چھ مقررہ زمروں KMC، KW&SC، K-Electric، SSGC، SSWMB اور SBCA میں تفویض کی تجویز دیتا ہے۔ غلطی ممکن ہے، غیر واضح شکایت کو انسانی جائزے کی ضرورت ہو سکتی ہے۔",
  },
  {
    id: 'faq-8',
    category: 'routing',
    questionEn: 'Can a complaint be assigned to two departments?',
    questionUr: 'کیا ایک شکایت دو محکموں کو تفویض ہو سکتی ہے؟',
    answerEn: "Yes. Up to two independent municipal issues can be assigned to separate departments. Each department can have its own officer, deadline and work status. Related symptoms caused by one root problem may belong to one department; complex cases may need review.",
    answerUr: "جی ہاں۔ زیادہ سے زیادہ دو الگ بلدیاتی مسائل الگ محکموں کو تفویض ہو سکتے ہیں۔ ہر محکمے کا افسر، آخری وقت اور کام کا اسٹیٹس الگ ہو سکتا ہے۔ ایک بنیادی مسئلے سے پیدا ہونے والی علامات ایک محکمے سے متعلق ہو سکتی ہیں؛ پیچیدہ شکایت جائزے میں جا سکتی ہے۔",
  },
  {
    id: 'faq-9',
    category: 'routing',
    questionEn: 'What does "Under Review" mean?',
    questionUr: '"زیرِ جائزہ" (Under Review) کا کیا مطلب ہے؟',
    answerEn: "Some reports need human review because their routing is uncertain or complex. Authorized department heads can review eligible cases and confirm up to two departments. For citizens, unconfirmed routing is shown as a neutral received status rather than a misleading department assignment.",
    answerUr: "غیر واضح یا پیچیدہ تفویض والی شکایت انسانی جائزے میں جا سکتی ہے۔ مجاز محکمانہ سربراہ اہل شکایات کا جائزہ لے کر زیادہ سے زیادہ دو محکموں کی تصدیق کر سکتے ہیں۔ شہری کو غیر تصدیق شدہ تفویض کی جگہ شکایت موصول ہونے کا عمومی اسٹیٹس دکھایا جاتا ہے۔",
  },
  {
    id: 'faq-10',
    category: 'tracking',
    questionEn: 'How will I know if my complaint has been resolved?',
    questionUr: 'مجھے کیسے معلوم ہوگا کہ شکایت حل ہو گئی ہے؟',
    answerEn: "An officer submits completion evidence for the department head to review. Work submitted for review is not yet verified resolution. Check the tracking status and, when signed in as the owner, available verified evidence and closure options. Separate departments may finish at different times. Email notifications are not guaranteed.",
    answerUr: "افسر تکمیل کا ثبوت محکمانہ سربراہ کے جائزے کے لیے بھیجتا ہے۔ زیر جائزہ کام ابھی تصدیق شدہ حل نہیں ہے۔ ٹریکنگ اسٹیٹس دیکھیں اور مالک کے طور پر لاگ ان کر کے دستیاب تصدیق شدہ ثبوت اور تکمیل کے اختیارات دیکھیں۔ محکموں کے کام مختلف وقت پر مکمل ہو سکتے ہیں۔ ای میل اطلاعات کی ضمانت نہیں۔",
  },
  {
    id: 'faq-11',
    category: 'routing',
    questionEn: 'Can a complaint assigned to the wrong department be corrected?',
    questionUr: 'اگر شکایت غلط محکمے کو چلی جائے تو کیا اسے درست کیا جا سکتا ہے؟',
    answerEn: "Yes. An authorized department head can correct eligible routing and transfer a department's complaint scope, including certain active assignments. Existing evidence or pending review can prevent a transfer. Independent work in another department is preserved.",
    answerUr: "جی ہاں۔ مجاز محکمانہ سربراہ اہل شکایت کی تفویض درست کر کے متعلقہ محکمانہ حصہ منتقل کر سکتا ہے، بعض جاری کام بھی۔ موجودہ ثبوت یا زیر جائزہ کارروائی منتقلی روک سکتی ہے۔ دوسرے محکمے کا الگ کام برقرار رہتا ہے۔",
  },
  {
    id: 'faq-12',
    category: 'privacy',
    questionEn: 'Is my personal information protected?',
    questionUr: 'کیا میری ذاتی معلومات محفوظ ہیں؟',
    answerEn: "Contact details and home address are kept in private records with access controls. Staff see the incident location and sanitized complaint text needed for their work. Automated redaction may miss some information, so avoid including personal identifiers in text or photos. Guest tracking does not display original text or private contact details.",
    answerUr: "رابطے کی معلومات اور گھر کا پتہ رسائی کے قواعد کے تحت نجی ریکارڈ میں رکھے جاتے ہیں۔ عملے کو کام کے لیے مسئلے کا مقام اور ذاتی معلومات سے صاف شدہ متن دکھایا جاتا ہے۔ خودکار فلٹر سے غلطی ہو سکتی ہے، لہٰذا متن یا تصویر میں نجی شناخت شامل نہ کریں۔ مہمان ٹریکنگ پر اصل متن یا نجی رابطے کی معلومات نہیں دکھتیں۔",
  },
  {
    id: 'faq-13',
    category: 'submission',
    questionEn: "Why do I need GPS and a live photo?",
    questionUr: "GPS اور براہ راست تصویر کیوں ضروری ہیں؟",
    answerEn: "They help identify the actual incident and provide evidence for review. Use Add location only when safely at the issue site. Automatic area identification shares coordinates and IP with BigDataCloud; GPS only is available. Do not enter dangerous areas or photograph private information.",
    answerUr: "یہ اصل مسئلے کی جگہ اور جائزے کے لیے ثبوت فراہم کرتے ہیں۔ محفوظ طور پر اصل مقام پر مقام شامل کریں منتخب کریں۔ خودکار شناخت میں GPS اور IP BigDataCloud کو بھیجے جاتے ہیں؛ صرف GPS بھی دستیاب ہے۔ خطرناک جگہ یا نجی معلومات کی تصویر سے گریز کریں۔",
  },
  {
    id: 'faq-14',
    category: 'tracking',
    questionEn: "When does the officer deadline begin?",
    questionUr: "افسر کا آخری وقت کب شروع ہوتا ہے؟",
    answerEn: "The work timer starts automatically when an officer is assigned. The department head sets the deadline and may approve an extension. Tracking displays the available effective deadline for each department separately.",
    answerUr: "افسر مقرر ہوتے ہی کام کا وقت خود شروع ہوتا ہے۔ سربراہ آخری وقت مقرر کرتا ہے اور توسیع منظور کر سکتا ہے۔ ٹریکنگ میں ہر محکمے کا دستیاب آخری وقت الگ دکھتا ہے۔",
  },
  {
    id: 'faq-15',
    category: 'tracking',
    questionEn: "How can I report an overdue officer assignment?",
    questionUr: "تاخیر پر افسر کی رپورٹ کیسے دوں؟",
    answerEn: "If the assignment is still unresolved 48 hours after its effective deadline, an eligible signed-in complaint owner can select Report officer, give a rating from 1 to 5 and submit a written note to the department head. Guest tracking alone does not authorize a report.",
    answerUr: "مؤثر آخری وقت کے ۴۸ گھنٹے بعد کام حل نہ ہو تو اہل لاگ ان شدہ مالک افسر کی رپورٹ منتخب کر کے ۱ سے ۵ ریٹنگ اور تحریری نوٹ سربراہ کو بھیج سکتا ہے۔ صرف مہمان ٹریکنگ رپورٹ کی اجازت نہیں دیتی۔",
  },
  {
    id: 'faq-16',
    category: 'routing',
    questionEn: "What happens if an officer flags a false complaint?",
    questionUr: "افسر شکایت کو غلط قرار دے تو کیا ہوگا؟",
    answerEn: "A flag is not a final decision. The department head reviews it and may approve or decline it. An approved flag closes the affected complaint scope without automatically closing independent work in another department.",
    answerUr: "نشان دہی حتمی فیصلہ نہیں۔ سربراہ جائزہ لے کر اسے منظور یا رد کر سکتا ہے۔ منظوری متعلقہ محکمانہ حصہ بند کرتی ہے، دوسرے محکمے کا الگ کام خود بخود بند نہیں ہوتا۔",
  },
  {
    id: 'faq-17',
    category: 'privacy',
    questionEn: "Can I manage cookies and browser storage?",
    questionUr: "کیا کوکیز اور براؤزر اسٹوریج کی ترتیبات بدل سکتا ہوں؟",
    answerEn: "Use Cookie settings in the footer. Essential browser storage supports authentication and preferences. Advertising and analytics cookies are not used. Clearing browser data may remove local drafts and saved preferences; keep your tracking receipt separately.",
    answerUr: "صفحے کے آخر میں کوکیز کی ترتیبات استعمال کریں۔ ضروری براؤزر اسٹوریج تصدیق اور ترجیحات کے لیے ہے۔ اشتہاری اور تجزیاتی کوکیز استعمال نہیں ہوتیں۔ براؤزر ڈیٹا صاف کرنے سے مسودے اور ترجیحات مٹ سکتی ہیں؛ رسید الگ محفوظ رکھیں۔",
  },
  {
    id: 'faq-18',
    category: 'submission',
    questionEn: "Is this an official emergency reporting service?",
    questionUr: "کیا یہ سرکاری ہنگامی شکایتی سروس ہے؟",
    answerEn: "No. This independent academic platform does not guarantee official response or repairs. For immediate danger or urgent intervention, contact the appropriate official emergency service instead.",
    answerUr: "نہیں۔ یہ آزاد تعلیمی پلیٹ فارم سرکاری کارروائی یا مرمت کی ضمانت نہیں دیتا۔ فوری خطرے یا ہنگامی مدد کے لیے متعلقہ سرکاری ایمرجنسی سروس سے رابطہ کریں۔",
  },
];

export const FaqPage: React.FC = () => {
  const { language, isRTL } = useLanguage();
  const ur = language === 'ur';

  const [openIds, setOpenIds] = useState<string[]>(['faq-1']);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const toggleItem = (id: string) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const categories = [
    { id: 'all', labelEn: 'All Questions', labelUr: 'تمام سوالات' },
    { id: 'submission', labelEn: 'Submissions', labelUr: 'شکایات درج کروانا' },
    { id: 'tracking', labelEn: 'Tracking & Numbers', labelUr: 'ٹریکنگ اور کوڈز' },
    { id: 'routing', labelEn: 'AI & Departments', labelUr: 'درجہ بندی و محکمے' },
    { id: 'privacy', labelEn: 'Privacy & Security', labelUr: 'رازداری اور تحفظ' },
  ];

  const filteredItems = FAQ_ITEMS.filter((item) => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    if (!matchesCategory) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const qText = (ur ? item.questionUr : item.questionEn).toLowerCase();
    const aText = (ur ? item.answerUr : item.answerEn).toLowerCase();
    return qText.includes(q) || aText.includes(q);
  });

  return (
    <div className="py-4 sm:py-7 text-start civic-kinetic-page">
      <div className="w-full max-w-[1000px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="space-y-3 sm:space-y-4 pb-6 sm:pb-8 border-b border-[#D9D3CC]">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#F1E8E6] border border-[#E4D0CE] px-3.5 py-1.5 text-xs sm:text-sm font-bold text-[#681822]">
            <HelpCircle className="w-4 h-4" />
            <span>{ur ? 'رہنمائی اور مدد' : 'Help & Information'}</span>
          </div>
          <h1 className="font-display font-black text-[clamp(2rem,3.4vw,3.4rem)] leading-[1.08] text-[#141414] tracking-[-0.035em] max-w-[950px]">
            {ur ? 'اکثر پوچھے جانے والے سوالات' : 'Frequently Asked Questions'}
          </h1>
          <p className="text-sm sm:text-base text-[#4A453E] max-w-2xl leading-[1.6] font-medium">
            {ur
              ? 'شکایت کے اندراج، نجی ٹریکنگ کوڈ، محکمانہ تفویض، آخری وقت، ثبوت اور ذاتی معلومات کے تحفظ سے متعلق سوالات کے جوابات۔'
              : 'Find answers about submitting civic complaints, private tracking codes, departmental assignment, deadlines, evidence and data protection.'}
          </p>
        </div>

        {/* Search & Category Filter Bar */}
        <div className="pt-6 sm:pt-8 space-y-4">
          <div className="relative">
            <Search className={`w-5 h-5 text-[#6A625C] absolute top-1/2 -translate-y-1/2 ${isRTL ? 'right-5' : 'left-5'}`} />
            <input
              type="text"
              aria-label={ur ? "سوال تلاش کریں" : "Search questions"}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={ur ? 'سوال یا موضوع تلاش کریں…' : 'Search questions or keywords…'}
              className={`w-full min-h-[52px] sm:min-h-[56px] rounded-2xl border border-[#D9D3CC] bg-white py-3 font-ui text-sm sm:text-base font-medium placeholder:font-normal placeholder:text-[#78716B] focus:border-[#681822] focus:outline-none focus:ring-2 focus:ring-[#681822]/15 ${
                isRTL ? 'pr-14 pl-5' : 'pl-14 pr-5'
              }`}
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-0.5">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                aria-pressed={selectedCategory === cat.id}
                className={`rounded-full px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer select-none ${
                  selectedCategory === cat.id
                    ? 'bg-[#681822] text-white shadow-xs'
                    : 'bg-[#FAF9F7] text-[#5A554E] border border-[#E5E3E0] hover:bg-white hover:text-[#141414]'
                }`}
              >
                {ur ? cat.labelUr : cat.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* FAQ Accordion List */}
        <div className="pt-6 sm:pt-7 space-y-3">
          {filteredItems.length > 0 ? (
            filteredItems.map((item) => {
              const isOpen = openIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  data-scroll-depth
                  className="civic-depth-card rounded-2xl sm:rounded-[20px] border border-[#E5E3E0] bg-white overflow-hidden shadow-[0_4px_18px_rgba(20,20,20,0.025)] transition-colors duration-300 hover:border-[#BA9698]"
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    aria-expanded={isOpen}
                    aria-controls={`${item.id}-answer`}
                    className="w-full min-h-[64px] sm:min-h-[76px] flex items-center justify-between gap-4 p-4 sm:px-6 sm:py-5 text-start cursor-pointer hover:bg-[#FAF9F7]/70 transition select-none"
                  >
                    <span className="font-bold text-[#141414] text-base sm:text-lg leading-snug tracking-tight">
                      {ur ? item.questionUr : item.questionEn}
                    </span>
                    <span
                      className={`shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#FAF9F7] border border-[#E5E3E0] flex items-center justify-center text-[#5A554E] transition-transform duration-300 ${
                        isOpen ? 'rotate-180 bg-[#F7EFF0] text-[#681822] border-[#F0D5D8]' : ''
                      }`}
                    >
                      <ChevronDown className="w-5 h-5" />
                    </span>
                  </button>

                  {isOpen && (
                    <div
                      id={`${item.id}-answer`}
                      className="px-4 sm:px-6 pb-5 sm:pb-6 pt-4 sm:pt-5 text-sm sm:text-base text-[#423C37] leading-[1.7] border-t border-[#F2EFEA] bg-[#FCFBF9]"
                    >
                      <p>{ur ? item.answerUr : item.answerEn}</p>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="p-10 rounded-[28px] bg-white border-2 border-[#E5E3E0] text-center space-y-3">
              <p className="text-lg sm:text-xl font-black text-[#141414]">
                {ur ? 'کوئی سوال نہیں ملا' : 'No matching questions found'}
              </p>
              <p className="text-base text-[#706A63]">
                {ur
                  ? 'براہ کرم دوسرا لفظ تلاش کریں یا کیٹیگری تبدیل کریں۔'
                  : 'Try adjusting your search terms or selecting another category.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="text-base font-bold text-[#681822] underline cursor-pointer"
              >
                {ur ? 'تمام سوالات دیکھیں' : 'View all questions'}
              </button>
            </div>
          )}
        </div>

        {/* Quick Action Box */}
        <div data-scroll-depth className="civic-depth-card mt-8 sm:mt-10 rounded-2xl sm:rounded-[24px] bg-[#EFEAE5] border border-[#E2D9D1] p-5 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 shadow-sm">
          <div className="space-y-2 text-start">
            <h3 className="font-bold text-xl sm:text-2xl text-[#141414] tracking-tight">
              {ur ? 'کیا آپ بلدیاتی مسئلہ درج کروانا چاہتے ہیں؟' : 'Ready to submit a civic complaint?'}
            </h3>
            <p className="text-sm sm:text-base text-[#5A554E] leading-relaxed">
              {ur
                ? 'اپنے علاقے کا مسئلہ روزمرہ رومن اردو میں درج کروائیں اور فوری ٹریکنگ حاصل کریں۔'
                : 'Describe your neighborhood issue in Roman Urdu and receive instant tracking.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full lg:w-auto">
            <Link to="/track" className="w-full sm:w-auto">
              <button
                type="button"
                className="w-full sm:w-auto inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 border-[#D9D3CC] bg-white px-6 py-3 text-sm sm:text-base font-bold text-[#141414] hover:bg-[#FAF9F7] transition cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-[#681822]" />
                <span>{ur ? 'شکایت ٹریک کریں' : 'Track Complaint'}</span>
              </button>
            </Link>

            <Link to="/submit" className="w-full sm:w-auto">
              <Button
                variant="primary"
                size="md"
                leftIcon={<PenTool className="w-3.5 h-3.5 text-white" />}
                className="w-full sm:w-auto min-h-[52px] px-6 text-sm sm:text-base font-bold"
              >
                {ur ? 'شکایت درج کریں' : 'Write Complaint'}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
