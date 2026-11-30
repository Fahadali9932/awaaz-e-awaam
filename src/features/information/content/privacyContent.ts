import { InfoDocumentContent } from '../types';
import { citizenCookieSessionsEnabled } from '../../../lib/citizenSessionApi';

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
          'When drafting a complaint, you may provide a name, Pakistani phone number, Karachi district, locality landmark, and a description of the public-service issue (up to 200 words). These fields are collected to structure a clear, readable civic grievance and assist in identifying the proper service category.',
        ],
      },
      {
        id: 'how-we-use-information',
        title: 'How We Use Information',
        paragraphs: [
          'The information you provide is processed to demonstrate automated complaint classification across civic categories such as electricity, water, sanitation, and gas. We do not sell, rent, or distribute your personal details to commercial advertising networks, data brokers, or third parties.',
        ],
      },
      {
        id: 'storage-and-privacy',
        title: 'Storage and Privacy',
        paragraphs: [
          'Submitted complaints and citizen account records are stored in the protected database. Limited in-progress draft information may remain in browser session storage. Your language and cookie preferences are stored locally; cookie preferences expire after 180 days. You can reopen them from the footer. We do not use analytics, advertising or tracking cookies.',
          citizenCookieSessionsEnabled ? 'Essential authentication cookies keep your account session secure. They contain random session identifiers or short-lived verification data, not your password. Sessions expire automatically; you can sign out or revoke active sessions. Remember me makes your session persistent for up to 30 days, subject to inactivity expiry.' : 'Authentication uses browser-stored session credentials. Sign out after using a shared device.',
        ],
      },
      {
        id: 'third-party-services',
        title: 'Third-Party Services',
        paragraphs: [
          'We load typography from Google Fonts so the platform renders cleanly in both English and Urdu. Google receives standard network requests from your browser to serve those font files. We do not incorporate social media trackers, external analytics suites, or behavioral tracking scripts.',
        ],
      },
      {
        id: 'questions-and-updates',
        title: 'Questions and Updates',
        paragraphs: [
          'As an academic project at Greenwich University in Karachi, inquiries regarding this policy can be shared through authorized institutional academic channels. This academic platform is not an official municipal complaint system. This policy will be updated when its data handling changes.',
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
          'شکایت کے اندراج کے دوران آپ اپنا نام، پاکستانی فون نمبر، کراچی کا متعلقہ ضلع، علاقائی پتہ اور مسئلے کی تفصیل (۲۰۰ الفاظ تک) درج کر سکتے ہیں۔ یہ معلومات شکایت کو واضح شکل دینے اور متعلقہ بلدیاتی شعبے کی شناخت کے لیے جمع کی جاتی ہیں۔',
        ],
      },
      {
        id: 'how-we-use-information',
        title: 'معلومات کا استعمال',
        paragraphs: [
          'فراہم کردہ معلومات بجلی، پانی، گیس اور نکاسی آب جیسے عوامی شعبوں میں شکایات کی خودکار درجہ بندی کے لیے استعمال ہوتی ہے۔ ہم آپ کی ذاتی معلومات کسی اشتہاری کمپنی یا تیسرے فریق کو فروخت یا فراہم نہیں کرتے۔',
        ],
      },
      {
        id: 'storage-and-privacy',
        title: 'ڈیٹا کا ذخیرہ اور رازداری',
        paragraphs: [
          'جمع شدہ شکایات اور شہری اکاؤنٹس محفوظ ڈیٹا بیس میں رکھے جاتے ہیں۔ زیر تکمیل مسودے کی محدود معلومات براؤزر سیشن میں رہ سکتی ہیں۔ زبان اور کوکیز کی ترجیحات مقامی طور پر محفوظ ہوتی ہیں۔ کوکیز کی ترجیحات ۱۸۰ دن بعد ختم ہو جاتی ہیں۔ آپ صفحے کے آخر سے انہیں دوبارہ دیکھ سکتے ہیں۔ ہم تجزیاتی، اشتہاری یا ٹریکنگ کوکیز استعمال نہیں کرتے۔',
          citizenCookieSessionsEnabled ? 'ضروری تصدیقی کوکیز آپ کے اکاؤنٹ کے سیشن کو محفوظ رکھتی ہیں۔ ان میں بے ترتیب سیشن شناخت یا مختصر مدت کی تصدیقی معلومات ہوتی ہیں، پاس ورڈ نہیں۔ سیشن خودکار طور پر ختم ہوتے ہیں۔ آپ سائن آؤٹ کر سکتے ہیں یا فعال سیشن ختم کر سکتے ہیں۔ یاد رکھنے کا اختیار غیر فعالیت کی حد کے تحت زیادہ سے زیادہ ۳۰ دن تک سیشن برقرار رکھتا ہے۔' : 'تصدیق کے لیے براؤزر میں سیشن کی معلومات محفوظ ہوتی ہیں۔ مشترکہ ڈیوائس پر استعمال کے بعد سائن آؤٹ کریں۔',
        ],
      },
      {
        id: 'third-party-services',
        title: 'بیرونی خدمات',
        paragraphs: [
          'اردو اور انگریزی کی خوبصورت نمائش کے لیے گوگل فونٹس استعمال کیے جاتے ہیں۔ اس دوران براؤزر گوگل کو فونٹس ڈاؤن لوڈ کرنے کی معیاری درخواست بھیجتا ہے۔ ویب سائٹ پر کوئی سوشل میڈیا ٹریکر یا اشتہاری کوڈ شامل نہیں ہے۔',
        ],
      },
      {
        id: 'questions-and-updates',
        title: 'سوالات اور ترامیم',
        paragraphs: [
          'گرین وچ یونیورسٹی کے تعلیمی منصوبے کے تحت پالیسی سے متعلق سوالات تعلیمی ذرائع کے ذریعے پوچھے جا سکتے ہیں۔ یہ تعلیمی پلیٹ فارم سرکاری بلدیاتی شکایتی نظام نہیں ہے۔ ڈیٹا کے استعمال میں تبدیلی کی صورت میں یہ پالیسی اپ ڈیٹ کی جائے گی۔',
        ],
      },
    ],
  },
};
