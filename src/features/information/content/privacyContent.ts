import { InfoDocumentContent } from '../types';

export const privacyContent: InfoDocumentContent = {
  en: {
    title: 'PRIVACY POLICY.',
    subtitle: 'How information is handled across the Awaaz-e-Awam platform.',
    returnHomeLabel: 'Return to Home',
    otherDocumentTitle: 'Terms of Use',
    otherDocumentPath: '/terms-of-use',
    sections: [
      {
        id: 'information-you-share',
        title: 'Information You Share',
        paragraphs: [
          "Complaint submission collects your name, Pakistani mobile number, optional email, required home address, complaint description (up to 200 words), incident location and live camera evidence. The exact incident GPS location is different from your home address unless the issue is at home. Account and complaint records also include status, timestamps and ownership information.",
        ],
      },
      {
        id: 'how-we-use-information',
        title: 'How We Use Information',
        paragraphs: [
          "We use information to validate the report, classify up to two independent issues, route and review complaints, track work and deadlines, verify evidence and handle citizen feedback. Contact details and home address are kept in private records. Department staff receive the incident location and sanitized complaint content needed for their work. Automated redaction is designed to remove personal identifiers but is not infallible; avoid placing sensitive information in the description or photograph.",
        ],
      },
      {
        id: 'storage-and-privacy',
        title: 'Storage and Privacy',
        paragraphs: [
          "Submitted records are stored using Supabase with access controls. Signed-in owners may view their submitted complaint text; guest tracking with a private receipt exposes limited status, confirmed department information and a sanitized narrative, not the original text or contact details. Keep tracking codes private. Limited draft data may remain in browser session storage. Essential browser storage supports authentication, language and preferences. Cookie choices are remembered for up to 180 days; advertising and analytics cookies are not used. Review preferences in the footer.",
        ],
      },
      {
        id: 'third-party-services',
        title: 'Third-Party Services',
        paragraphs: [
          "Cloudflare hosts the website and Supabase provides database, authentication and storage services. If you choose automatic area identification, BigDataCloud receives GPS coordinates and your internet IP to identify the area. You may choose GPS only instead. Google Fonts, where loaded, receive ordinary browser network requests. New citizen passwords are screened using Have I Been Pwned Pwned Passwords: only a five-character hash prefix is sent, not the password, email or complete hash. We do not use advertising or analytics cookies.",
        ],
      },
      {
        id: 'questions-and-updates',
        title: 'Questions and Updates',
        paragraphs: [
          "For privacy concerns use the institutional project channels described on Contact Us. Do not share tracking codes, passwords or personal records publicly. This independent academic project is not an official municipal complaint system. No fixed record-deletion timetable is represented here; this policy may be updated as data handling changes.",
        ],
      },
    ],
  },
  ur: {
    title: 'رازداری کی پالیسی',
    subtitle: 'آوازِ عوام کے پلیٹ فارم پر معلومات کے استعمال اور رازداری کی تفصیلات۔',
    returnHomeLabel: 'مرکزی صفحہ پر واپس جائیں',
    otherDocumentTitle: 'استعمال کے ضوابط',
    otherDocumentPath: '/terms-of-use',
    sections: [
      {
        id: 'information-you-share',
        title: 'معلومات جو آپ فراہم کرتے ہیں',
        paragraphs: [
          "شکایت درج کرتے وقت نام، پاکستانی موبائل نمبر، اختیاری ای میل، لازمی گھر کا پتہ، زیادہ سے زیادہ ۲۰۰ الفاظ میں تفصیل، مسئلے کا مقام اور براہ راست کیمرے سے ثبوت لیا جاتا ہے۔ مسئلے کا درست GPS مقام گھر کے پتے سے الگ ہے، سوائے اس صورت کے جب مسئلہ گھر پر ہو۔ اکاؤنٹ اور شکایت میں اسٹیٹس، اوقات اور ملکیت کا ریکارڈ بھی شامل ہے۔",
        ],
      },
      {
        id: 'how-we-use-information',
        title: 'معلومات کا استعمال',
        paragraphs: [
          "معلومات شکایت کی تصدیق، زیادہ سے زیادہ دو الگ مسائل کی درجہ بندی، محکمانہ تفویض، جائزے، آخری وقت، ثبوت اور شہری رائے کے لیے استعمال ہوتی ہیں۔ رابطے کی تفصیلات اور گھر کا پتہ نجی ریکارڈ میں رکھے جاتے ہیں۔ محکمانہ عملے کو کام کے لیے ضروری مسئلے کا مقام اور ذاتی معلومات سے صاف شدہ متن دکھایا جاتا ہے۔ خودکار رازداری فلٹر سے غلطی ہو سکتی ہے، اس لیے متن اور تصویر میں حساس معلومات شامل نہ کریں۔",
        ],
      },
      {
        id: 'storage-and-privacy',
        title: 'ڈیٹا کا ذخیرہ اور رازداری',
        paragraphs: [
          "ریکارڈ Supabase کے رسائی کنٹرول کے تحت محفوظ ہوتے ہیں۔ لاگ ان شدہ مالک اپنی شکایت کا اصل متن دیکھ سکتا ہے؛ نجی ٹریکنگ رسید کے ذریعے مہمان کو محدود اسٹیٹس، تصدیق شدہ محکمہ اور ذاتی معلومات سے صاف شدہ متن دکھایا جاتا ہے، اصل متن یا رابطہ معلومات نہیں۔ ٹریکنگ کوڈ نجی رکھیں۔ محدود مسودہ براؤزر سیشن میں رہ سکتا ہے۔ ضروری اسٹوریج تصدیق، زبان اور ترجیحات کے لیے ہے۔ کوکیز کی ترجیحات ۱۸۰ دن تک محفوظ رہتی ہیں؛ اشتہاری یا تجزیاتی کوکیز استعمال نہیں ہوتیں۔ نیچے سے ترتیبات دیکھیں۔",
        ],
      },
      {
        id: 'third-party-services',
        title: 'بیرونی خدمات',
        paragraphs: [
          "Cloudflare ویب سائٹ کی ہوسٹنگ اور Supabase ڈیٹا بیس، تصدیق اور اسٹوریج فراہم کرتے ہیں۔ خودکار علاقہ شناخت منتخب کرنے پر BigDataCloud کو GPS مقام اور انٹرنیٹ IP ملتا ہے۔ آپ صرف GPS بھی منتخب کر سکتے ہیں۔ جہاں Google Fonts لوڈ ہوں وہاں براؤزر عام نیٹ ورک درخواست بھیجتا ہے۔ نئے شہری پاس ورڈ کی جانچ Have I Been Pwned سے ہوتی ہے؛ صرف ہیش کے ابتدائی پانچ حروف بھیجے جاتے ہیں، پاس ورڈ، ای میل یا مکمل ہیش نہیں۔ اشتہاری یا تجزیاتی کوکیز استعمال نہیں ہوتیں۔",
        ],
      },
      {
        id: 'questions-and-updates',
        title: 'سوالات اور ترامیم',
        paragraphs: [
          "رازداری کے سوالات کے لیے رابطے کے صفحے پر بیان کردہ تعلیمی ذرائع استعمال کریں۔ ٹریکنگ کوڈ، پاس ورڈ یا ذاتی ریکارڈ عوامی طور پر شیئر نہ کریں۔ یہ آزاد تعلیمی منصوبہ سرکاری شکایتی نظام نہیں۔ ریکارڈ حذف کرنے کی کوئی مقررہ مدت یہاں بیان نہیں کی گئی۔ معلومات کے استعمال میں تبدیلی پر پالیسی اپ ڈیٹ ہو سکتی ہے۔",
        ],
      },
    ],
  },
};
