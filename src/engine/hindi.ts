/**
 * Hindi to English legal glossary for retrieval. The knowledge base and the clause rules
 * are English, so a question typed in Hindi is expanded with the English terms it means
 * before keyword search and topic classification. Longer phrases are matched first.
 */
const GLOSSARY: Array<[string, string]> = [
  ['मकान-मालिक', 'landlord'],
  ['मकान मालिक', 'landlord'],
  ['मालिक', 'landlord owner'],
  ['किराएदार', 'tenant'],
  ['किरायेदार', 'tenant'],
  ['किराया बढ़', 'rent increase escalation'],
  ['बढ़ोतरी', 'increase escalation'],
  ['बढ़ा', 'increase'],
  ['किराया', 'rent'],
  ['किराए', 'rent'],
  ['सिक्योरिटी', 'security deposit'],
  ['डिपॉज़िट', 'deposit'],
  ['डिपॉजिट', 'deposit'],
  ['जमा', 'deposit'],
  ['एडवांस', 'advance deposit'],
  ['वापस', 'refund return'],
  ['रिफ़ंड', 'refund'],
  ['रिफंड', 'refund'],
  ['जल्दी छोड़', 'leave early lock-in terminate'],
  ['छोड़', 'vacate leave'],
  ['ख़ाली', 'vacate'],
  ['खाली', 'vacate'],
  ['लॉक-इन', 'lock-in'],
  ['लॉक इन', 'lock-in'],
  ['नोटिस', 'notice'],
  ['बेदख़ल', 'eviction evict'],
  ['बेदखल', 'eviction evict'],
  ['निकाल', 'evict eviction vacate'],
  ['ताला', 'lock eviction'],
  ['सामान', 'belongings eviction'],
  ['पानी', 'water essential supply'],
  ['बिजली', 'electricity power essential supply'],
  ['लिफ़्ट', 'lift essential supply'],
  ['काट', 'cut off disconnect'],
  ['मरम्मत', 'repairs maintenance'],
  ['पेंट', 'painting'],
  ['सफ़ाई', 'cleaning'],
  ['टूट-फूट', 'wear and tear'],
  ['रजिस्ट्रेशन', 'registration register'],
  ['पंजीकरण', 'registration register'],
  ['रजिस्टर', 'registration register'],
  ['स्टांप', 'stamp duty'],
  ['स्टाम्प', 'stamp duty'],
  ['अदालत', 'court legal proceedings'],
  ['कोर्ट', 'court legal proceedings'],
  ['पुलिस', 'police complaint'],
  ['जुर्माना', 'penalty fine'],
  ['लेट फ़ीस', 'late fee penalty'],
  ['ब्याज', 'interest penalty'],
  ['मेहमान', 'guests visitors'],
  ['सबलेट', 'sublet'],
  ['प्रवेश', 'entry enter inspect'],
  ['आ सकता', 'enter entry visit'],
  ['ज़्यादा रुक', 'overstay holdover'],
  ['रुकने', 'overstay holdover'],
  ['लीज़', 'lease'],
  ['लाइसेंस', 'licence leave and licence'],
  ['समझौता', 'agreement'],
  ['संदेश', 'message draft'],
  ['पत्र', 'letter draft'],
  ['लिखें', 'write draft'],
  ['कौन', 'which'],
  ['बदलाव', 'change changes'],
  ['सबसे ज़रूरी', 'most important'],
  ['ज़रूरी', 'important'],
  ['साइन', 'sign'],
  ['महीने', 'months'],
  ['साल', 'year'],
  ['ग़ैरक़ानूनी', 'unlawful'],
  ['कानून', 'law'],
  ['क़ानून', 'law'],
]

const HAS_DEVANAGARI = /[ऀ-ॿ]/

/** Appends the English meaning of every Hindi legal term found; English text passes through unchanged. */
export function withEnglishTerms(text: string): string {
  if (!HAS_DEVANAGARI.test(text)) return text
  const extra: string[] = []
  for (const [hi, en] of GLOSSARY) if (text.includes(hi)) extra.push(en)
  return extra.length ? `${text} ${extra.join(' ')}` : text
}
