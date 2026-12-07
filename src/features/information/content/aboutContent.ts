import { InfoDocumentContent } from '../types';

export const aboutContent: InfoDocumentContent = {
  en: {
    title: 'ABOUT US.',
    subtitle: 'A civic complaint platform built to make reporting everyday public-service issues simpler and more accessible.',
    returnHomeLabel: 'Return to Home',
    otherDocumentTitle: 'Contact Us',
    otherDocumentPath: '/contact',
    sections: [
      {
        id: 'our-purpose',
        title: 'Our Purpose',
        paragraphs: [
          "Awaaz-e-Awam supports reporting roads and municipal services, water and sewerage, electricity, gas, solid waste and building-control issues through six configured department categories. Citizens can describe an issue in Roman Urdu, Urdu or English. The trained classifier proposes up to two independent department assignments; uncertain or more complex reports may require human review. The model is not infallible.",
        ],
      },
      {
        id: 'the-team',
        title: 'The Team',
        leadCredit: {
          teamIntro: 'BUILT BY A TEAM OF FIVE.',
          name: 'Fahad Ali',
          role: 'Team Leader & Lead Developer',
          teamAcknowledgment: 'Supported by four fellow team members.',
        },
        paragraphs: [
          "Awaaz-e-Awam was developed as an academic software engineering capstone project at Greenwich University in Karachi, Pakistan. It is an independent student initiative, not an official municipal service or a guarantee of repairs.",
        ],
      },
    ],
  },
  ur: {
    title: 'ہمارا تعارف',
    subtitle: 'شہری مسائل کے اندراج کو آسان اور ہر شہری کی پہنچ میں لانے کے لیے تیار کردہ پلیٹ فارم۔',
    returnHomeLabel: 'مرکزی صفحہ پر واپس جائیں',
    otherDocumentTitle: 'ہم سے رابطہ کریں',
    otherDocumentPath: '/contact',
    sections: [
      {
        id: 'our-purpose',
        title: 'ہمارا مقصد',
        paragraphs: [
          "آوازِ عوام سڑکوں اور بلدیاتی خدمات، پانی و سیوریج، بجلی، گیس، کچرے اور تعمیراتی ضوابط سے متعلق چھ محکمانہ زمروں میں شکایات درج کرنے کی سہولت دیتا ہے۔ شہری رومن اردو، اردو یا انگریزی میں مسئلہ بیان کر سکتے ہیں۔ تربیت یافتہ ماڈل زیادہ سے زیادہ دو الگ محکموں کی تجویز دیتا ہے۔ غیر واضح یا پیچیدہ شکایات انسانی جائزے میں جا سکتی ہیں۔ ماڈل سے غلطی بھی ہو سکتی ہے۔",
        ],
      },
      {
        id: 'the-team',
        title: 'منصوبے کی ٹیم',
        leadCredit: {
          teamIntro: 'پانچ ارکان پر مشتمل ٹیم کی تخلیق۔',
          name: 'فہد علی (Fahad Ali)',
          role: 'ٹیم لیڈر اور لیڈ ڈویلپر',
          teamAcknowledgment: 'دیگر چار ساتھی اراکین کے اشتراک اور تعاون سے۔',
        },
        paragraphs: [
          "آوازِ عوام گرین وچ یونیورسٹی، کراچی کا تعلیمی سافٹ ویئر انجینئرنگ کیپسٹون منصوبہ ہے۔ یہ طلبہ کی خود مختار کاوش ہے، سرکاری بلدیاتی سروس نہیں اور مرمت کی ضمانت نہیں دیتا۔",
        ],
      },
    ],
  },
};
