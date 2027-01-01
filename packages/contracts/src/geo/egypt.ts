import { EGYPT_GOVERNORATES } from '../egyptian-id.js';

export interface District {
  /** Stable id such as `19-03`: governorate code and position in the list. Only ever append to a list. */
  id: string;
  ar: string;
  en: string;
}
export interface Governorate {
  /** The two digits that the National ID uses. */
  code: string;
  ar: string;
  en: string;
  /** Centre of the capital, where the map opens when the person has not shared a position. */
  lat: number;
  lng: number;
  districts: District[];
}

/** `code|lat|lng|district ar=district en|…`. Kept as text so that the whole country is one short table. */
const TABLE = `
01|30.0444|31.2357|مدينة نصر أول=Nasr City 1|مدينة نصر ثان=Nasr City 2|مصر الجديدة=Heliopolis|النزهة=El Nozha|عين شمس=Ain Shams|المطرية=El Matareya|المرج=El Marg|السلام أول=El Salam 1|السلام ثان=El Salam 2|الزيتون=El Zeitoun|حدائق القبة=Hadayek El Kobba|الأميرية=El Amiriya|الزاوية الحمراء=El Zawya El Hamra|الشرابية=El Sharabiya|الساحل=El Sahel|شبرا=Shubra|روض الفرج=Rod El Farag|بولاق أبو العلا=Bulaq Abu El Ela|الأزبكية=El Azbakeya|الموسكي=El Mosky|باب الشعرية=Bab El Shaaria|الوايلي=El Waily|العباسية=Abbassia|الجمالية=El Gamaliya|الدرب الأحمر=El Darb El Ahmar|عابدين=Abdeen|السيدة زينب=El Sayeda Zeinab|الخليفة=El Khalifa|المقطم=El Mokattam|منشأة ناصر=Manshiyat Naser|مصر القديمة=Old Cairo|قصر النيل=Qasr El Nil|جاردن سيتي=Garden City|الزمالك=Zamalek|البساتين=El Basatin|دار السلام=Dar El Salam|المعادي=Maadi|طرة=Tura|المعصرة=El Maasara|حلوان=Helwan|التبين=El Tebbin|15 مايو=15 May City|التجمع الأول=First Settlement|التجمع الثالث=Third Settlement|التجمع الخامس=Fifth Settlement|الرحاب=El Rehab|مدينتي=Madinaty|الشروق=El Shorouk|بدر=Badr City|العاصمة الإدارية الجديدة=New Administrative Capital
02|31.2001|29.9187|المنتزه أول=El Montaza 1|المنتزه ثان=El Montaza 2|سيدي جابر=Sidi Gaber|سيدي بشر=Sidi Bishr|سموحة=Smouha|ميامي=Miami|العصافرة=El Asafra|المندرة=El Mandara|أبو قير=Abu Qir|الرمل أول=El Raml 1|الرمل ثان=El Raml 2|باب شرقي=Bab Sharqi|محرم بك=Moharam Bek|العطارين=El Attarin|المنشية=El Mansheya|الجمرك=El Gomrok|اللبان=El Labban|كرموز=Karmouz|مينا البصل=Mina El Basal|الدخيلة=El Dekheila|العجمي=El Agamy|العامرية أول=El Amreya 1|العامرية ثان=El Amreya 2|برج العرب=Borg El Arab|برج العرب الجديدة=New Borg El Arab
03|31.2653|32.3019|حي الشرق=El Sharq|حي العرب=El Arab|حي المناخ=El Manakh|حي الضواحي=El Dawahy|حي الزهور=El Zohour|حي الجنوب=El Ganoub|حي غرب=El Gharb|بورفؤاد=Port Fouad
04|29.9668|32.5498|حي السويس=Suez District|حي الأربعين=El Arbaeen|حي عتاقة=Ataka|حي فيصل=Faisal|حي الجناين=El Ganayen|العين السخنة=Ain Sokhna
11|31.4165|31.8133|دمياط=Damietta|دمياط الجديدة=New Damietta|رأس البر=Ras El Bar|فارسكور=Faraskour|كفر سعد=Kafr Saad|الزرقا=El Zarqa|كفر البطيخ=Kafr El Batikh|عزبة البرج=Ezbet El Borg|السرو=El Sarw|الروضة=El Rawda|ميت أبو غالب=Mit Abu Ghalib
12|31.0409|31.3785|حي شرق المنصورة=East Mansoura|حي غرب المنصورة=West Mansoura|مركز المنصورة=Mansoura Center|طلخا=Talkha|ميت غمر=Mit Ghamr|دكرنس=Dekernes|أجا=Aga|منية النصر=Minyat El Nasr|السنبلاوين=El Senbellawein|بلقاس=Belqas|شربين=Sherbin|المنزلة=El Manzala|المطرية=El Matareya|الجمالية=El Gamaliya|تمي الأمديد=Temay El Amdeed|بني عبيد=Bani Ebeid|نبروه=Nabaroh|ميت سلسيل=Mit Salsil|محلة دمنة=Mahallat Damana|جمصة=Gamasa|الكردي=El Kurdi
13|30.5877|31.5020|الزقازيق أول=Zagazig 1|الزقازيق ثان=Zagazig 2|مركز الزقازيق=Zagazig Center|العاشر من رمضان=10th of Ramadan|بلبيس=Belbeis|منيا القمح=Minya El Qamh|أبو حماد=Abu Hammad|أبو كبير=Abu Kebir|فاقوس=Faqous|ههيا=Hehya|ديرب نجم=Diarb Negm|كفر صقر=Kafr Saqr|أولاد صقر=Awlad Saqr|الحسينية=El Husseiniya|الإبراهيمية=El Ibrahimiya|مشتول السوق=Mashtoul El Souk|القرين=El Qareen|القنايات=El Qenayat|الصالحية الجديدة=New Salhia|صان الحجر=San El Hagar
14|30.4592|31.1858|بنها=Banha|قليوب=Qalyub|شبرا الخيمة أول=Shubra El Kheima 1|شبرا الخيمة ثان=Shubra El Kheima 2|القناطر الخيرية=El Qanater El Khayreya|الخانكة=El Khanka|كفر شكر=Kafr Shukr|طوخ=Tukh|قها=Qaha|العبور=Obour City|الخصوص=El Khosous|شبين القناطر=Shibin El Qanater
15|31.1107|30.9388|كفر الشيخ=Kafr El Sheikh|دسوق=Desouk|فوه=Fuwwah|مطوبس=Metoubes|بلطيم=Baltim|البرلس=El Burullus|الحامول=El Hamoul|بيلا=Bella|الرياض=El Reyad|سيدي سالم=Sidi Salem|قلين=Qallin|سيدي غازي=Sidi Ghazi|مصيف بلطيم=Baltim Resort
16|30.7865|31.0004|حي أول طنطا=Tanta 1|حي ثان طنطا=Tanta 2|مركز طنطا=Tanta Center|المحلة الكبرى أول=El Mahalla El Kubra 1|المحلة الكبرى ثان=El Mahalla El Kubra 2|كفر الزيات=Kafr El Zayat|زفتى=Zefta|السنطة=El Santa|قطور=Qutour|بسيون=Basyoun|سمنود=Samannoud
17|30.5526|31.0090|شبين الكوم=Shibin El Kom|مدينة السادات=Sadat City|منوف=Menouf|سرس الليان=Sers El Lyan|أشمون=Ashmoun|الباجور=El Bagour|قويسنا=Quesna|بركة السبع=Berket El Saba|تلا=Tala|الشهداء=El Shohada
18|31.0341|30.4682|دمنهور=Damanhour|كفر الدوار=Kafr El Dawar|رشيد=Rashid|إدكو=Edko|أبو المطامير=Abu El Matamir|أبو حمص=Abu Homs|الدلنجات=El Delengat|المحمودية=El Mahmoudiyah|الرحمانية=El Rahmaniya|إيتاي البارود=Itay El Barud|حوش عيسى=Hosh Issa|شبراخيت=Shubrakhit|كوم حمادة=Kom Hamada|بدر=Badr|وادي النطرون=Wadi El Natrun|النوبارية الجديدة=New Nubaria
19|30.5965|32.2715|حي أول=First District|حي ثان=Second District|حي ثالث / الشيخ زايد=Third District / Sheikh Zayed|مركز الإسماعيلية=Ismailia Center|التل الكبير=El Tal El Kebir|القصاصين=El Qassasin|أبو صوير=Abu Suwir|فايد=Fayed|القنطرة شرق=El Qantara East|القنطرة غرب=El Qantara West|الإسماعيلية الجديدة=New Ismailia|نفيشة=Nefisha|سرابيوم=Serapeum
21|30.0131|31.2089|الدقي=Dokki|العجوزة=Agouza|المهندسين=Mohandessin|بولاق الدكرور=Bulaq El Dakrour|إمبابة=Imbaba|الوراق=El Warraq|الهرم=El Haram|فيصل=Faisal|العمرانية=El Omraniya|الطالبية=El Talbia|المنيب=El Moneeb|جنوب الجيزة=South Giza|حدائق الأهرام=Hadayek El Ahram|6 أكتوبر أول=6th of October 1|6 أكتوبر ثان=6th of October 2|الشيخ زايد=Sheikh Zayed City|حدائق أكتوبر=Hadayek October|كرداسة=Kerdasa|أوسيم=Ausim|منشأة القناطر=Manshiyat El Qanater|أبو النمرس=Abu El Nomros|الحوامدية=El Hawamdeya|البدرشين=El Badrasheen|العياط=El Ayyat|الصف=El Saff|أطفيح=Atfih|الواحات البحرية=Bahariya Oasis
22|29.0661|31.0994|بني سويف=Beni Suef|بني سويف الجديدة=New Beni Suef|الواسطى=El Wasta|ناصر=Nasser|إهناسيا=Ihnasya|ببا=Beba|سمسطا=Sumusta|الفشن=El Fashn
23|29.3084|30.8428|الفيوم=Fayoum|الفيوم الجديدة=New Fayoum|طامية=Tamiya|سنورس=Snouris|إطسا=Itsa|إبشواي=Ibsheway|يوسف الصديق=Youssef El Seddik
24|28.1099|30.7503|المنيا=Minya|المنيا الجديدة=New Minya|العدوة=El Idwa|مغاغة=Maghagha|بني مزار=Bani Mazar|مطاي=Matay|سمالوط=Samalut|أبو قرقاص=Abu Qurqas|ملوي=Mallawi|دير مواس=Deir Mawas
25|27.1809|31.1837|حي شرق أسيوط=East Asyut|حي غرب أسيوط=West Asyut|مركز أسيوط=Asyut Center|أسيوط الجديدة=New Asyut|ديروط=Dayrout|القوصية=El Qusiya|منفلوط=Manfalut|أبنوب=Abnoub|الفتح=El Fath|أبو تيج=Abu Tig|الغنايم=El Ghanayem|ساحل سليم=Sahel Selim|البداري=El Badari|صدفا=Sedfa
26|26.5569|31.6948|حي شرق سوهاج=East Sohag|حي غرب سوهاج=West Sohag|مركز سوهاج=Sohag Center|سوهاج الجديدة=New Sohag|طما=Tama|طهطا=Tahta|جهينة=Juhayna|المراغة=El Maragha|المنشأة=El Monshah|أخميم=Akhmim|ساقلتة=Saqultah|جرجا=Girga|العسيرات=El Usayrat|البلينا=El Balyana|دار السلام=Dar El Salam
27|26.1551|32.7160|قنا=Qena|قنا الجديدة=New Qena|أبو تشت=Abu Tesht|فرشوط=Farshut|نجع حمادي=Nag Hammadi|الوقف=El Waqf|دشنا=Dishna|قفط=Qift|قوص=Qus|نقادة=Naqada
28|24.0889|32.8998|أسوان=Aswan|أسوان الجديدة=New Aswan|دراو=Daraw|كوم أمبو=Kom Ombo|نصر النوبة=Nasr El Nuba|إدفو=Edfu|كلابشة=Kalabsha|السباعية=El Sebaiya|الرديسية=El Radisia|البصيلية=El Basiliya|أبو سمبل=Abu Simbel
29|25.6872|32.6396|الأقصر=Luxor|الأقصر الجديدة=New Luxor|طيبة الجديدة=New Tiba|القرنة=El Qurna|البياضية=El Bayadiya|الزينية=El Zayniya|الطود=El Tod|أرمنت=Armant|إسنا=Esna
31|27.2579|33.8116|الغردقة أول=Hurghada 1|الغردقة ثان=Hurghada 2|رأس غارب=Ras Gharib|سفاجا=Safaga|القصير=El Quseir|مرسى علم=Marsa Alam|الشلاتين=Shalateen|حلايب=Halayeb
32|25.4514|30.5464|الخارجة=El Kharga|الداخلة=El Dakhla|الفرافرة=El Farafra|باريس=Paris|بلاط=Balat
33|31.3543|27.2373|مرسى مطروح=Marsa Matrouh|الحمام=El Hamam|العلمين=El Alamein|العلمين الجديدة=New Alamein|الضبعة=El Dabaa|النجيلة=El Negaila|سيدي براني=Sidi Barrani|السلوم=El Salloum|سيوة=Siwa|الساحل الشمالي=North Coast
34|31.1316|33.7984|العريش أول=El Arish 1|العريش ثان=El Arish 2|العريش ثالث=El Arish 3|الشيخ زويد=Sheikh Zuweid|رفح=Rafah|بئر العبد=Bir El Abd|الحسنة=El Hasana|نخل=Nakhl
35|28.2410|33.6222|الطور=El Tor|شرم الشيخ=Sharm El Sheikh|دهب=Dahab|نويبع=Nuweiba|طابا=Taba|سانت كاترين=Saint Catherine|أبو رديس=Abu Redis|أبو زنيمة=Abu Zenima|رأس سدر=Ras Sedr`;

/** All 27 governorates with their cities, centres and districts. */
export const EGYPT_GEO: readonly Governorate[] = TABLE.trim()
  .split('\n')
  .map((line) => {
    const [code, lat, lng, ...districts] = line.split('|') as [string, string, string, ...string[]];
    return {
      code,
      ...EGYPT_GOVERNORATES[code]!,
      lat: Number(lat),
      lng: Number(lng),
      districts: districts.map((d, i) => {
        const [ar, en] = d.split('=') as [string, string];
        return { id: `${code}-${String(i + 1).padStart(2, '0')}`, ar, en };
      }),
    };
  });

const byCode = new Map(EGYPT_GEO.map((g) => [g.code, g]));
const byDistrict = new Map(EGYPT_GEO.flatMap((g) => g.districts.map((d) => [d.id, d] as const)));

export const governorateOf = (code: string | null | undefined): Governorate | undefined => byCode.get(code ?? '');
export const districtOf = (id: string | null | undefined): District | undefined => byDistrict.get(id ?? '');

/** Finds the governorate behind a name in either language, as older records hold it. */
export const governorateByName = (name: string | null | undefined): Governorate | undefined =>
  EGYPT_GEO.find((g) => g.ar === name?.trim() || g.en.toLowerCase() === name?.trim().toLowerCase());

/** Distance along the earth's surface in kilometres. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** The governorate whose centre is closest, for a first guess from the position of a phone. */
export function nearestGovernorate(at: { lat: number; lng: number }): Governorate {
  return EGYPT_GEO.reduce((best, g) => (distanceKm(at, g) < distanceKm(at, best) ? g : best));
}
