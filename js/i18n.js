// Arabic / English interface strings. t('key', {n: 3}) fills {n}.
const D = {
  ar: {
    appName: 'رفيق القرآن', appTag: 'رفيقك الذكي للقراءة والحفظ',
    navHome: 'الرئيسية', navMushaf: 'المصحف', navListen: 'الاستماع', navRecite: 'التسميع', navMemorize: 'الحفظ', navStats: 'التقدم',
    loading: 'جارٍ التحميل…', loadFail: 'تعذّر تحميل نص القرآن من المصدر. تحقّق من اتصالك بالإنترنت ثم أعد المحاولة.', retry: 'إعادة المحاولة',
    hello: 'السلام عليكم', helloName: 'السلام عليكم يا {name}', welcomeSub: 'خطوة صغيرة كل يوم تصنع حفظاً ثابتاً.',
    lastRead: 'آخر موضع قراءة', continueReading: 'متابعة القراءة', startReading: 'ابدأ القراءة', noLast: 'لم تبدأ القراءة بعد. ابدأ من سورة الفاتحة.',
    ayah: 'آية', ayahs: 'آيات', surah: 'سورة', juz: 'جزء',
    streak: 'أيام متتالية', todayGoal: 'هدف اليوم', memorized: 'آيات محفوظة', completedSurahs: 'سور مكتملة', readTime: 'وقت القراءة',
    minutes: 'دقيقة', weekly: 'هذا الأسبوع', monthly: 'آخر ٣٠ يوماً', shortcuts: 'اختصارات', ayahsRead: 'آيات مقروءة',
    goalOf: '{a} من {b} آية', editGoal: 'تعديل الهدف', goalLabel: 'عدد الآيات اليومي', save: 'حفظ', cancel: 'إلغاء',
    dueReview: 'مراجعات مستحقة اليوم', noDue: 'لا توجد مراجعات مستحقة. أحسنت!', review: 'راجع الآن',
    surahs: 'السور', juzs: 'الأجزاء', searchPh: 'ابحث عن سورة أو آية، أو اكتب 2:255', searchAyahs: 'بحث في الآيات', results: 'النتائج',
    noResults: 'لا نتائج', fontSize: 'حجم الخط', translation: 'الترجمة', verseMode: 'آية في سطر', prevSurah: 'السورة السابقة', nextSurah: 'السورة التالية',
    listenAyah: 'استمع', reciteThis: 'سمّع هذه السورة', memorizeThis: 'احفظ هذه السورة', meccan: 'مكية', medinan: 'مدنية',
    pageOf: 'صفحة {a} من {b}', allSurahs: 'كل السور', backToList: 'فهرس السور', jumpTo: 'انتقل',
    reciter: 'القارئ', playSurah: 'تشغيل السورة', speed: 'السرعة', repeatAyah: 'تكرار الآية', times: 'مرات', fromAyah: 'من آية', toAyah: 'إلى آية',
    audioBlocked: 'تعذّر تشغيل الصوت: البيئة التي يُعرض فيها الموقع تمنع تحميل الملفات الصوتية من خوادم التلاوات (EveryAyah). عند استضافة المشروع على خادمك الخاص يعمل الاستماع مباشرة.',
    audioSrc: 'التلاوات من EveryAyah.com',
    reciteTitle: 'التسميع الذكي', reciteSub: 'اختر المقطع، أخفِ النص، ثم اقرأ من حفظك وسيقارن النظام قراءتك بالنص الصحيح.',
    start: 'ابدأ التسميع', stop: 'إنهاء', listening: 'أستمع إليك…', heard: 'ما تم التقاطه', heardEmpty: 'سيظهر هنا ما تقرؤه.',
    correct: 'مطابقة', wrong: 'مختلفة', missing: 'لم تُقرأ', pending: 'لم يصل إليها بعد',
    score: 'نسبة التطابق', result: 'نتيجة الجلسة', words: 'كلمة', tryAgain: 'أعد التسميع', showText: 'إظهار النص', hideText: 'إخفاء النص',
    correctIs: 'الصواب', youSaid: 'سُمع منك', notRead: 'لم تُقرأ هذه الكلمة', inAyah: 'في الآية',
    sttNone: 'التعرف على الصوت غير متاح في هذه الواجهة (يعمل في متصفح Chrome أو Edge على الكمبيوتر). يمكنك التسميع كتابةً بدلاً من ذلك.',
    sttDenied: 'لم يُسمح باستخدام الميكروفون. يمكنك التسميع كتابةً.', sttError: 'حدث خطأ في خدمة التعرف على الصوت. حاول مرة أخرى.',
    sttUnavailableLang: 'خدمة التعرف على الصوت لا تدعم العربية في هذا الحساب حالياً. استخدم التسميع الكتابي.',
    sttBusy: 'الخدمة مشغولة الآن، حاول بعد لحظات.',
    typeMode: 'تسميع كتابي', voiceMode: 'تسميع صوتي', typePh: 'اكتب الآيات من حفظك هنا (التشكيل غير مطلوب)…', check: 'تحقّق',
    disclaimer: 'المقارنة تعتمد على تحويل الصوت إلى نص، فهي تكشف الكلمات المنسية والمبدّلة ولا تحكم على أحكام التجويد أو مخارج الحروف.',
    memTitle: 'وضع الحفظ', memSub: 'آية آية: اقرأ، كرّر، ثم أخفِ الكلمات تدريجياً حتى تستظهرها.',
    level: 'مستوى الإخفاء', l0: 'كامل', l1: 'جزئي', l2: 'أوائل الحروف', l3: 'مخفي', repeats: 'التكرار', tapRepeat: 'كرّرتها',
    prevAyah: 'السابقة', nextAyah: 'التالية', testNow: 'اختبر حفظك', selfGood: 'أتقنتها', selfBad: 'تحتاج مراجعة', mastery: 'مستوى الإتقان',
    startMem: 'ابدأ الحفظ', choose: 'اختر', range: 'المقطع',
    statsTitle: 'الإحصائيات والتقدم', sessions: 'سجل جلسات التسميع', date: 'التاريخ', mistakes: 'الأخطاء', pastMistakes: 'الأخطاء المتكررة', noSessions: 'لا توجد جلسات بعد. ابدأ أول تسميع.',
    memMap: 'خريطة الحفظ', perSurah: 'لكل سورة',
    account: 'الحساب والمزامنة', guest: 'تستخدم الموقع كزائر — يُحفظ تقدمك في هذا المتصفح فقط.', synced: 'تقدمك محفوظ في حسابك على Claude ويُزامن بين أجهزتك.',
    syncing: 'جارٍ المزامنة…', syncErr: 'تعذّرت المزامنة، سيُحفظ محلياً وتُعاد المحاولة.', exportData: 'نسخ بياناتي', importData: 'استيراد', resetData: 'مسح كل البيانات', confirmReset: 'هل تريد فعلاً مسح كل تقدمك؟ لا يمكن التراجع.', copied: 'تم النسخ',
    importPh: 'الصق هنا نسخة البيانات', imported: 'تم الاستيراد', badImport: 'البيانات غير صالحة',
    savedPos: 'حُفظ موضع القراءة', savePos: 'حفظ الموضع', copy: 'نسخ', source: 'المصدر: نص المصحف بالرسم العثماني من موسوعة القرآن الكريم (QuranEnc) عبر حزمة quran-json، والترجمة الإنجليزية: Saheeh International.',
    days: ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'],
    selectSurah: 'السورة', minutesShort: 'د', mins: '{n} دقيقة', sessionsCount: 'جلسات التسميع', avgScore: 'متوسط التطابق',
    reviewHint: 'المراجعة المتباعدة: كلما أتقنت المقطع طالت المدة قبل المراجعة التالية.', nextReview: 'المراجعة القادمة', today: 'اليوم',
    loadingAll: 'تحميل المصحف كاملاً للبحث…'
  },
  en: {
    appName: 'Quran Companion', appTag: 'Your smart reading & memorization companion',
    navHome: 'Home', navMushaf: 'Mushaf', navListen: 'Listen', navRecite: 'Recite', navMemorize: 'Memorize', navStats: 'Progress',
    loading: 'Loading…', loadFail: 'Could not load the Quran text from its source. Check your connection and try again.', retry: 'Retry',
    hello: 'Assalamu alaikum', helloName: 'Assalamu alaikum, {name}', welcomeSub: 'A small step every day builds lasting memorization.',
    lastRead: 'Last read', continueReading: 'Continue reading', startReading: 'Start reading', noLast: 'You have not started yet. Begin with Al-Fatihah.',
    ayah: 'ayah', ayahs: 'ayahs', surah: 'Surah', juz: 'Juz',
    streak: 'Day streak', todayGoal: "Today's goal", memorized: 'Ayahs memorized', completedSurahs: 'Surahs completed', readTime: 'Reading time',
    minutes: 'min', weekly: 'This week', monthly: 'Last 30 days', shortcuts: 'Shortcuts', ayahsRead: 'Ayahs read',
    goalOf: '{a} of {b} ayahs', editGoal: 'Edit goal', goalLabel: 'Ayahs per day', save: 'Save', cancel: 'Cancel',
    dueReview: 'Reviews due today', noDue: 'No reviews due. Well done!', review: 'Review now',
    surahs: 'Surahs', juzs: 'Juz', searchPh: 'Search a surah or ayah, or type 2:255', searchAyahs: 'Search ayahs', results: 'Results',
    noResults: 'No results', fontSize: 'Font size', translation: 'Translation', verseMode: 'One ayah per line', prevSurah: 'Previous surah', nextSurah: 'Next surah',
    listenAyah: 'Listen', reciteThis: 'Recite this surah', memorizeThis: 'Memorize this surah', meccan: 'Meccan', medinan: 'Medinan',
    pageOf: 'Page {a} of {b}', allSurahs: 'All surahs', backToList: 'Surah index', jumpTo: 'Go',
    reciter: 'Reciter', playSurah: 'Play surah', speed: 'Speed', repeatAyah: 'Repeat ayah', times: 'times', fromAyah: 'From ayah', toAyah: 'To ayah',
    audioBlocked: 'Audio could not play: the environment showing this site blocks audio files from the recitation servers (EveryAyah). When you host the project yourself, listening works directly.',
    audioSrc: 'Recitations from EveryAyah.com',
    reciteTitle: 'Smart recitation', reciteSub: 'Pick a passage, hide the text and recite from memory; your recitation is compared with the correct text.',
    start: 'Start reciting', stop: 'Finish', listening: 'Listening…', heard: 'What was heard', heardEmpty: 'What you recite appears here.',
    correct: 'Matched', wrong: 'Different', missing: 'Not read', pending: 'Not reached yet',
    score: 'Match rate', result: 'Session result', words: 'words', tryAgain: 'Recite again', showText: 'Show text', hideText: 'Hide text',
    correctIs: 'Correct', youSaid: 'Heard', notRead: 'This word was not read', inAyah: 'in ayah',
    sttNone: 'Speech recognition is not available here (it works in Chrome or Edge on a computer). You can recite by typing instead.',
    sttDenied: 'Microphone permission was not granted. You can recite by typing.', sttError: 'The speech service failed. Please try again.',
    sttUnavailableLang: 'Speech recognition does not support Arabic for this account right now. Use typed recitation.',
    sttBusy: 'The service is busy, try again shortly.',
    typeMode: 'Typed recitation', voiceMode: 'Voice recitation', typePh: 'Type the ayahs from memory (diacritics not needed)…', check: 'Check',
    disclaimer: 'Comparison relies on speech-to-text: it catches forgotten and swapped words, not tajweed rules or pronunciation.',
    memTitle: 'Memorize', memSub: 'Ayah by ayah: read, repeat, then hide words gradually until you know it by heart.',
    level: 'Hiding level', l0: 'Full', l1: 'Partial', l2: 'First letters', l3: 'Hidden', repeats: 'Repeats', tapRepeat: 'I repeated it',
    prevAyah: 'Previous', nextAyah: 'Next', testNow: 'Test yourself', selfGood: 'I know it', selfBad: 'Needs review', mastery: 'Mastery',
    startMem: 'Start memorizing', choose: 'Choose', range: 'Passage',
    statsTitle: 'Statistics & progress', sessions: 'Recitation sessions', date: 'Date', mistakes: 'Mistakes', pastMistakes: 'Recurring mistakes', noSessions: 'No sessions yet. Start your first recitation.',
    memMap: 'Memorization map', perSurah: 'per surah',
    account: 'Account & sync', guest: 'You are using the site as a guest — progress is saved in this browser only.', synced: 'Your progress is saved to your Claude account and syncs across devices.',
    syncing: 'Syncing…', syncErr: 'Sync failed; saved locally and will retry.', exportData: 'Copy my data', importData: 'Import', resetData: 'Erase all data', confirmReset: 'Really erase all your progress? This cannot be undone.', copied: 'Copied',
    importPh: 'Paste a data copy here', imported: 'Imported', badImport: 'Invalid data',
    savedPos: 'Reading position saved', savePos: 'Save position', copy: 'Copy', source: 'Source: Uthmani Quran text from The Noble Qur’an Encyclopedia (QuranEnc) via the quran-json package; English translation: Saheeh International.',
    days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    selectSurah: 'Surah', minutesShort: 'm', mins: '{n} min', sessionsCount: 'Recitation sessions', avgScore: 'Average match',
    reviewHint: 'Spaced review: the better you know a passage, the longer until its next review.', nextReview: 'Next review', today: 'Today',
    loadingAll: 'Loading the full Quran for search…'
  }
};

let lang = 'ar';
try { lang = localStorage.getItem('rq-lang') || 'ar'; } catch {}
export const getLang = () => lang;
export function setLang(l) {
  lang = l;
  try { localStorage.setItem('rq-lang', l); } catch {}
  applyLang();
}
export function t(k, vars) {
  let s = D[lang][k] ?? D.ar[k] ?? k;
  if (vars && typeof s === 'string') for (const [a, b] of Object.entries(vars)) s = s.replaceAll(`{${a}}`, b);
  return s;
}
export function applyLang() {
  const h = document.documentElement;
  h.lang = lang; h.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('appName');
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  const b = document.getElementById('langBtn'); if (b) b.textContent = lang === 'ar' ? 'EN' : 'ع';
}
