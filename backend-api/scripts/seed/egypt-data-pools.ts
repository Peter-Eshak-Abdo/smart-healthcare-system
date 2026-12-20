export interface GovernorateInfo {
  code: string; // official 2-digit Egyptian National ID governorate code
  nameAr: string;
  nameEn: string;
  cities: Array<{ ar: string; en: string; lat: number; lng: number }>;
  areaCode: string;
}

export const EGYPT_GOVERNORATES: GovernorateInfo[] = [
  {
    code: '19',
    nameAr: 'الإسماعيلية',
    nameEn: 'Ismailia',
    areaCode: '64',
    cities: [
      { ar: 'حي ثالث - الشيخ زايد', en: 'Sheikh Zayed', lat: 30.6043, lng: 32.2723 },
      { ar: 'السلطان حسين', en: 'Sultan Hussein', lat: 30.5965, lng: 32.2715 },
      { ar: 'جامعة قناة السويس', en: 'Suez Canal Univ District', lat: 30.6212, lng: 32.2698 },
      { ar: 'فايد', en: 'Fayed', lat: 30.3264, lng: 32.3016 },
    ],
  },
  {
    code: '01',
    nameAr: 'القاهرة',
    nameEn: 'Cairo',
    areaCode: '2',
    cities: [
      { ar: 'المعادي', en: 'Maadi', lat: 29.9602, lng: 31.2569 },
      { ar: 'مدينة نصر', en: 'Nasr City', lat: 30.0511, lng: 31.3656 },
      { ar: 'مصر الجديدة', en: 'Heliopolis', lat: 30.0897, lng: 31.3267 },
      { ar: 'التجمع الخامس', en: 'New Cairo', lat: 30.0074, lng: 31.4913 },
      { ar: 'وسط البلد', en: 'Downtown', lat: 30.0444, lng: 31.2357 },
      { ar: 'شبرا', en: 'Shubra', lat: 30.0722, lng: 31.2456 },
    ],
  },
  {
    code: '21',
    nameAr: 'الجيزة',
    nameEn: 'Giza',
    areaCode: '2',
    cities: [
      { ar: 'الدقي', en: 'Dokki', lat: 30.0385, lng: 31.2119 },
      { ar: 'المهندسين', en: 'Mohandessin', lat: 30.0561, lng: 31.2016 },
      { ar: 'الشيخ زايد', en: 'Sheikh Zayed City', lat: 30.0419, lng: 30.9854 },
      { ar: '6 أكتوبر', en: '6th of October', lat: 29.9608, lng: 30.9222 },
      { ar: 'الهرم', en: 'Haram', lat: 29.9927, lng: 31.1604 },
    ],
  },
  {
    code: '02',
    nameAr: 'الإسكندرية',
    nameEn: 'Alexandria',
    areaCode: '3',
    cities: [
      { ar: 'سموحة', en: 'Smouha', lat: 31.2156, lng: 29.9553 },
      { ar: 'سيدي جابر', en: 'Sidi Gaber', lat: 31.2202, lng: 29.9422 },
      { ar: 'محرم بك', en: 'Moharam Bek', lat: 31.1912, lng: 29.9082 },
      { ar: 'ميامي', en: 'Miami', lat: 31.2695, lng: 29.9904 },
    ],
  },
  {
    code: '03',
    nameAr: 'بورسعيد',
    nameEn: 'Port Said',
    areaCode: '66',
    cities: [
      { ar: 'حي الشرق', en: 'El Sharq', lat: 31.2653, lng: 32.3019 },
      { ar: 'بورفؤاد', en: 'Port Fouad', lat: 31.2469, lng: 32.3237 },
    ],
  },
  {
    code: '04',
    nameAr: 'السويس',
    nameEn: 'Suez',
    areaCode: '62',
    cities: [
      { ar: 'حي الأربعين', en: 'El Arbaeen', lat: 29.9737, lng: 32.5263 },
      { ar: 'حي فيصل', en: 'Faisal', lat: 30.0021, lng: 32.5015 },
    ],
  },
  {
    code: '12',
    nameAr: 'الدقهلية',
    nameEn: 'Dakahlia',
    areaCode: '50',
    cities: [
      { ar: 'المنصورة', en: 'Mansoura', lat: 31.0409, lng: 31.3785 },
      { ar: 'طلخا', en: 'Talkha', lat: 31.0536, lng: 31.3775 },
    ],
  },
  {
    code: '16',
    nameAr: 'الغربية',
    nameEn: 'Gharbia',
    areaCode: '40',
    cities: [
      { ar: 'طنطا', en: 'Tanta', lat: 30.7865, lng: 31.0004 },
      { ar: 'المحلة الكبرى', en: 'El-Mahalla', lat: 30.9706, lng: 31.1669 },
    ],
  },
  {
    code: '25',
    nameAr: 'أسيوط',
    nameEn: 'Assiut',
    areaCode: '88',
    cities: [
      { ar: 'مدينة أسيوط', en: 'Assiut City', lat: 27.1783, lng: 31.1859 },
      { ar: 'أبنوب', en: 'Abnoub', lat: 27.2696, lng: 31.1511 },
    ],
  },
  {
    code: '29',
    nameAr: 'الأقصر',
    nameEn: 'Luxor',
    areaCode: '95',
    cities: [
      { ar: 'مدينة الأقصر', en: 'Luxor City', lat: 25.6872, lng: 32.6396 },
      { ar: 'الكرنك', en: 'Karnak', lat: 25.7188, lng: 32.6573 },
    ],
  },
];

export const MALE_FIRST_NAMES: Array<[string, string]> = [
  ['أحمد', 'Ahmed'], ['محمد', 'Mohamed'], ['محمود', 'Mahmoud'], ['عمر', 'Omar'],
  ['يوسف', 'Youssef'], ['كريم', 'Karim'], ['طارق', 'Tarek'], ['خالد', 'Khaled'],
  ['مصطفى', 'Mostafa'], ['عمرو', 'Amr'], ['إبراهيم', 'Ibrahim'], ['علي', 'Ali'],
  ['حسن', 'Hassan'], ['حسين', 'Hussein'], ['سامي', 'Sami'], ['شريف', 'Sherif'],
  ['هشام', 'Hesham'], ['وائل', 'Wael'], ['رامي', 'Ramy'], ['تامر', 'Tamer'],
  ['ياسر', 'Yasser'], ['زياد', 'Ziad'], ['مروان', 'Marwan'], ['أدم', 'Adam'],
  ['بيتر', 'Peter'], ['مينا', 'Mina'], ['جورج', 'George'], ['مارك', 'Mark'],
  ['أنس', 'Anas'], ['سيف', 'Seif'], ['ماجد', 'Maged'], ['هاني', 'Hany'],
  ['أسامة', 'Ossama'], ['أيمن', 'Ayman'], ['وليد', 'Walid'], ['عادل', 'Adel'],
  ['سمير', 'Samir'], ['صلاح', 'Salah'], ['بلال', 'Belal'], ['إسلام', 'Islam'],
];

export const FEMALE_FIRST_NAMES: Array<[string, string]> = [
  ['منى', 'Mona'], ['سلمى', 'Salma'], ['فاطمة', 'Fatma'], ['مريم', 'Mariam'],
  ['نور', 'Nour'], ['سارة', 'Sara'], ['ياسمين', 'Yasmine'], ['ندى', 'Nada'],
  ['دينا', 'Dina'], ['هبة', 'Heba'], ['آية', 'Aya'], ['رنا', 'Rana'],
  ['ريم', 'Reem'], ['هدى', 'Hoda'], ['إيمان', 'Eman'], ['رانيا', 'Rania'],
  ['مي', 'Mai'], ['نهى', 'Noha'], ['أمل', 'Amal'], ['شيماء', 'Shaimaa'],
  ['هاجر', 'Hagar'], ['فريدة', 'Farida'], ['لينا', 'Lina'], ['ملك', 'Malak'],
  ['مارينا', 'Marina'], ['مريم', 'Maryam'], ['كلارا', 'Clara'], ['ايريني', 'Irene'],
  ['سمر', 'Samar'], ['غادة', 'Ghada'], ['نجلاء', 'Naglaa'], ['علا', 'Ola'],
  ['جنا', 'Jana'], ['تسنيم', 'Tasneem'], ['بسمة', 'Basma'], ['رضوى', 'Radwa'],
  ['أسماء', 'Asmaa'], ['حبيبة', 'Habiba'], ['زينة', 'Zeina'], ['خلود', 'Kholoud'],
];

export const FAMILY_NAMES: Array<[string, string]> = [
  ['المنصوري', 'El-Mansoury'], ['الشافعي', 'El-Shafei'], ['عبدالرحمن', 'Abdelrahman'], ['عبدالله', 'Abdallah'],
  ['حسنين', 'Hassanein'], ['سليمان', 'Soliman'], ['فهمي', 'Fahmy'], ['الخطيب', 'El-Khatib'],
  ['الجندي', 'El-Gendy'], ['النشار', 'El-Nashar'], ['العربي', 'El-Araby'], ['زكي', 'Zaki'],
  ['صادق', 'Sadek'], ['نصار', 'Nassar'], ['بدوي', 'Badawy'], ['رشدي', 'Roushdy'],
  ['فرج', 'Farag'], ['عيسى', 'Eissa'], ['موسى', 'Moussa'], ['حامد', 'Hamed'],
  ['شاهين', 'Shahin'], ['متولي', 'Metwally'], ['السيد', 'El-Sayed'], ['عثمان', 'Othman'],
  ['جلال', 'Galal'], ['كامل', 'Kamel'], ['مجدي', 'Magdy'], ['فؤاد', 'Fouad'],
  ['عطية', 'Attia'], ['خميس', 'Khamis'], ['شعبان', 'Shaaban'], ['رمضان', 'Ramadan'],
  ['غريب', 'Gharib'], ['عوض', 'Awad'], ['بدر', 'Badr'], ['قنديل', 'Kandil'],
  ['العزب', 'El-Ezaby'], ['توفيق', 'Tawfik'], ['مهران', 'Mehran'], ['الشناوي', 'El-Shennawy'],
];

export const SPECIALTIES: Array<{ code: string; name_en: string; name_ar: string; feeBase: number }> = [
  { code: 'internal_medicine', name_en: 'Internal Medicine', name_ar: 'باطنة عامة', feeBase: 300 },
  { code: 'cardiology', name_en: 'Cardiology', name_ar: 'قلب وأوعية دموية', feeBase: 550 },
  { code: 'pediatrics', name_en: 'Pediatrics', name_ar: 'أطفال وحديثي الولادة', feeBase: 300 },
  { code: 'orthopedics', name_en: 'Orthopedics', name_ar: 'عظام ومفاصل', feeBase: 400 },
  { code: 'neurology', name_en: 'Neurology', name_ar: 'مخ وأعصاب', feeBase: 500 },
  { code: 'pulmonology', name_en: 'Pulmonology', name_ar: 'صدرية وجهاز تنفسي', feeBase: 380 },
  { code: 'dermatology', name_en: 'Dermatology', name_ar: 'جلدية وتناسلية', feeBase: 350 },
  { code: 'obstetrics_gynecology', name_en: 'Obstetrics & Gynecology', name_ar: 'نساء وتوليد', feeBase: 400 },
  { code: 'ophthalmology', name_en: 'Ophthalmology', name_ar: 'رمد وجراحة عيون', feeBase: 380 },
  { code: 'ent', name_en: 'ENT (Otolaryngology)', name_ar: 'أنف وأذن وحنجرة', feeBase: 350 },
  { code: 'general_surgery', name_en: 'General Surgery', name_ar: 'جراحة عامة', feeBase: 450 },
  { code: 'urology', name_en: 'Urology', name_ar: 'مسالك بولية', feeBase: 400 },
  { code: 'psychiatry', name_en: 'Psychiatry', name_ar: 'طب نفسي', feeBase: 550 },
  { code: 'emergency_medicine', name_en: 'Emergency Medicine', name_ar: 'طب الطوارئ', feeBase: 300 },
  { code: 'gastroenterology', name_en: 'Gastroenterology', name_ar: 'جهاز هضمي وكبد', feeBase: 450 },
  { code: 'endocrinology', name_en: 'Endocrinology & Diabetes', name_ar: 'غدد صماء وسكر', feeBase: 420 },
  { code: 'nephrology', name_en: 'Nephrology', name_ar: 'أمراض الكلى', feeBase: 450 },
  { code: 'rheumatology', name_en: 'Rheumatology', name_ar: 'روماتيزم ومناعة', feeBase: 450 },
  { code: 'oncology', name_en: 'Oncology', name_ar: 'أورام', feeBase: 600 },
  { code: 'hematology', name_en: 'Hematology', name_ar: 'أمراض الدم', feeBase: 480 },
  { code: 'dentistry', name_en: 'Dentistry', name_ar: 'أسنان', feeBase: 300 },
  { code: 'general_practice', name_en: 'General Practice', name_ar: 'طب عام', feeBase: 250 },
];

export const ICD10_CATALOG: Array<{ code: string; title_en: string; title_ar: string; is_chronic_default: boolean }> = [
  { code: 'I10', title_en: 'Essential (primary) hypertension', title_ar: 'ارتفاع ضغط الدم الأولي', is_chronic_default: true },
  { code: 'E11.9', title_en: 'Type 2 diabetes mellitus without complications', title_ar: 'مرض السكري من النوع الثاني', is_chronic_default: true },
  { code: 'E10.9', title_en: 'Type 1 diabetes mellitus', title_ar: 'مرض السكري من النوع الأول', is_chronic_default: true },
  { code: 'J45.9', title_en: 'Bronchial asthma', title_ar: 'الربو الشعبي (حساسية الصدر)', is_chronic_default: true },
  { code: 'I48.91', title_en: 'Atrial fibrillation', title_ar: 'الرجفان الأذيني', is_chronic_default: true },
  { code: 'I25.10', title_en: 'Ischemic heart disease', title_ar: 'قصور الشرايين التاجية', is_chronic_default: true },
  { code: 'I50.9', title_en: 'Heart failure', title_ar: 'ضعف عضلة القلب', is_chronic_default: true },
  { code: 'E03.9', title_en: 'Hypothyroidism', title_ar: 'قصور الغدة الدرقية', is_chronic_default: true },
  { code: 'E78.5', title_en: 'Hyperlipidemia', title_ar: 'ارتفاع الدهون والكوليسترول', is_chronic_default: true },
  { code: 'N18.3', title_en: 'Chronic kidney disease, stage 3', title_ar: 'قصور كلوي مزمن (المرحلة الثالثة)', is_chronic_default: true },
  { code: 'K25.9', title_en: 'Gastric ulcer', title_ar: 'قرحة المعدة', is_chronic_default: false },
  { code: 'K21.9', title_en: 'Gastroesophageal reflux disease (GERD)', title_ar: 'ارتجاع المريء', is_chronic_default: true },
  { code: 'J06.9', title_en: 'Acute upper respiratory infection', title_ar: 'التهاب حاد في الجهاز التنفسي العلوي', is_chronic_default: false },
  { code: 'J02.9', title_en: 'Acute pharyngitis', title_ar: 'التهاب الحلق الحاد', is_chronic_default: false },
  { code: 'J03.9', title_en: 'Acute tonsillitis', title_ar: 'التهاب اللوزتين الحاد', is_chronic_default: false },
  { code: 'J20.9', title_en: 'Acute bronchitis', title_ar: 'التهاب الشعب الهوائية الحاد', is_chronic_default: false },
  { code: 'J18.9', title_en: 'Pneumonia', title_ar: 'التهاب رئوي', is_chronic_default: false },
  { code: 'A09', title_en: 'Acute gastroenteritis', title_ar: 'نزلة معوية حادة', is_chronic_default: false },
  { code: 'N39.0', title_en: 'Urinary tract infection', title_ar: 'التهاب المسالك البولية', is_chronic_default: false },
  { code: 'M54.5', title_en: 'Low back pain', title_ar: 'آلام أسفل الظهر', is_chronic_default: false },
  { code: 'M17.9', title_en: 'Knee osteoarthritis', title_ar: 'خشونة مفصل الركبة', is_chronic_default: true },
  { code: 'G43.9', title_en: 'Migraine', title_ar: 'الصداع النصفي (الشقيقة)', is_chronic_default: true },
  { code: 'L20.9', title_en: 'Atopic dermatitis (eczema)', title_ar: 'الإكزيما التأتبية', is_chronic_default: true },
  { code: 'H10.9', title_en: 'Conjunctivitis', title_ar: 'التهاب ملتحمة العين', is_chronic_default: false },
  { code: 'D50.9', title_en: 'Iron deficiency anemia', title_ar: 'أنيميا نقص الحديد', is_chronic_default: false },
  { code: 'E55.9', title_en: 'Vitamin D deficiency', title_ar: 'نقص فيتامين د', is_chronic_default: false },
  { code: 'F41.1', title_en: 'Generalized anxiety disorder', title_ar: 'اضطراب القلق العام', is_chronic_default: true },
  { code: 'K70.9', title_en: 'Chronic liver disease', title_ar: 'أمراض الكبد المزمنة', is_chronic_default: true },
  { code: 'R51', title_en: 'Headache', title_ar: 'صداع', is_chronic_default: false },
  { code: 'R50.9', title_en: 'Fever, unspecified', title_ar: 'ارتفاع درجة الحرارة (حمى)', is_chronic_default: false },
];

export const ALLERGENS_CATALOG: Array<{
  allergen_type: 'ingredient' | 'drug_class' | 'food' | 'environmental';
  code: string;
  name_en: string;
  name_ar: string;
}> = [
  { allergen_type: 'drug_class', code: 'CLS-PENICILLINS', name_en: 'Penicillins', name_ar: 'البنسلين ومشتقاته' },
  { allergen_type: 'drug_class', code: 'CLS-CEPHALOSPORINS', name_en: 'Cephalosporins', name_ar: 'السيفالوسبورينات' },
  { allergen_type: 'drug_class', code: 'CLS-BETA-LACTAMS', name_en: 'Beta-lactam antibiotics', name_ar: 'بيتا لاكتام' },
  { allergen_type: 'drug_class', code: 'CLS-NSAIDS', name_en: 'NSAIDs (Ibuprofen/Diclofenac)', name_ar: 'مسكنات غير ستيرويدية (NSAIDs)' },
  { allergen_type: 'drug_class', code: 'CLS-SULFONAMIDES', name_en: 'Sulfonamides (Sulfa)', name_ar: 'مركبات السلفا' },
  { allergen_type: 'drug_class', code: 'CLS-MACROLIDES', name_en: 'Macrolides', name_ar: 'الماكروليدات' },
  { allergen_type: 'drug_class', code: 'CLS-FLUOROQUINOLONES', name_en: 'Fluoroquinolones', name_ar: 'الفلوروكينولونات' },
  { allergen_type: 'drug_class', code: 'CLS-ANTIPLATELETS', name_en: 'Aspirin / Antiplatelets', name_ar: 'الأسبرين ومضادات الصفائح' },
  { allergen_type: 'ingredient', code: 'ING-IBUPROFEN', name_en: 'Ibuprofen', name_ar: 'إيبوبروفين' },
  { allergen_type: 'ingredient', code: 'ING-ASPIRIN', name_en: 'Aspirin', name_ar: 'أسبرين' },
  { allergen_type: 'ingredient', code: 'ING-DICLOFENAC', name_en: 'Diclofenac', name_ar: 'ديكلوفيناك' },
  { allergen_type: 'ingredient', code: 'ING-AMOXICILLIN', name_en: 'Amoxicillin', name_ar: 'أموكسيسيلين' },
  { allergen_type: 'food', code: 'FOOD-PEANUT', name_en: 'Peanuts / Nuts', name_ar: 'الفول السوداني والمكسرات' },
  { allergen_type: 'food', code: 'FOOD-SHELLFISH', name_en: 'Shellfish / Seafood', name_ar: 'المأكولات البحرية' },
  { allergen_type: 'food', code: 'FOOD-DAIRY', name_en: 'Dairy / Milk Proteins', name_ar: 'منتجات الألبان' },
  { allergen_type: 'environmental', code: 'ENV-DUST', name_en: 'Dust Mites', name_ar: 'عث الغبار والأتربة' },
  { allergen_type: 'environmental', code: 'ENV-POLLEN', name_en: 'Pollen', name_ar: 'حبوب اللقاح' },
];

export const CLINIC_PARTNERS = [
  { id: 'fac-cairo-clinic-01', name: 'عيادة المعادي التخصصية', nameEn: 'Maadi Specialist Clinic', type: 'clinic' as const, govIdx: 1, address: '14 شارع 9، المعادي، القاهرة', phone: '+20223581234', license: 'EG-FAC-CL-001' },
  { id: 'fac-scu-hospital-01', name: 'مستشفى جامعة قناة السويس التخصصي', nameEn: 'Suez Canal University Hospital', type: 'hospital' as const, govIdx: 0, address: 'الطريق الدائري، الإسماعيلية', phone: '+20643208810', license: 'EG-FAC-HS-002' },
  { id: 'fac-ism-general-01', name: 'مستشفى الإسماعيلية العام', nameEn: 'Ismailia General Hospital', type: 'hospital' as const, govIdx: 0, address: 'شارع محمد علي، الإسماعيلية', phone: '+20643914011', license: 'EG-FAC-HS-003' },
  { id: 'fac-kasr-hospital-01', name: 'مستشفى القصر العيني التعليمي', nameEn: 'Kasr Al-Ainy Hospital', type: 'hospital' as const, govIdx: 1, address: 'شارع القصر العيني، القاهرة', phone: '+20223654100', license: 'EG-FAC-HS-004' },
  { id: 'fac-ainshams-hosp-01', name: 'مستشفى عين شمس التخصصي', nameEn: 'Ain Shams Specialized Hospital', type: 'hospital' as const, govIdx: 1, address: 'شارع الخليفة المأمون، العباسية، القاهرة', phone: '+20224024111', license: 'EG-FAC-HS-005' },
  { id: 'fac-daralfouad-01', name: 'مستشفى دار الفؤاد', nameEn: 'Dar Al Fouad Hospital', type: 'hospital' as const, govIdx: 2, address: 'المحور المركزي، 6 أكتوبر، الجيزة', phone: '+20238247247', license: 'EG-FAC-HS-006' },
  { id: 'fac-cleopatra-01', name: 'مستشفى كليوباترا', nameEn: 'Cleopatra Hospital', type: 'hospital' as const, govIdx: 1, address: 'ميدان صلاح الدين، مصر الجديدة، القاهرة', phone: '+20224143931', license: 'EG-FAC-HS-007' },
  { id: 'fac-alex-main-01', name: 'المستشفى الرئيسي الجامعي بالإسكندرية', nameEn: 'Alexandria Main University Hospital', type: 'hospital' as const, govIdx: 3, address: 'شارع شامبليون، الأزاريطة، الإسكندرية', phone: '+2034862506', license: 'EG-FAC-HS-008' },
  { id: 'fac-mansoura-med-01', name: 'مستشفى المنصورة الجامعي', nameEn: 'Mansoura University Hospital', type: 'hospital' as const, govIdx: 6, address: 'شارع الجمهورية، المنصورة', phone: '+20502202930', license: 'EG-FAC-HS-009' },
  { id: 'fac-tanta-hosp-01', name: 'مستشفى طنطا الجامعي', nameEn: 'Tanta University Hospital', type: 'hospital' as const, govIdx: 7, address: 'شارع الجيش، طنطا', phone: '+20403335544', license: 'EG-FAC-HS-010' },
  { id: 'fac-portsaid-cl-01', name: 'مجمع عيادات بورسعيد الطبية', nameEn: 'Port Said Medical Clinics', type: 'clinic' as const, govIdx: 4, address: 'شارع 23 يوليو، حي الشرق، بورسعيد', phone: '+20663234510', license: 'EG-FAC-CL-011' },
  { id: 'fac-suez-cl-01', name: 'عيادات السويس التخصصية', nameEn: 'Suez Specialized Clinics', type: 'clinic' as const, govIdx: 5, address: 'شارع الجيش، السويس', phone: '+20623331209', license: 'EG-FAC-CL-012' },
  { id: 'fac-assiut-hosp-01', name: 'مستشفى أسيوط الجامعي', nameEn: 'Assiut University Hospital', type: 'hospital' as const, govIdx: 8, address: 'الحرم الجامعي، أسيوط', phone: '+20882413000', license: 'EG-FAC-HS-013' },
  { id: 'fac-luxor-hosp-01', name: 'مستشفى الأقصر الدولي', nameEn: 'Luxor International Hospital', type: 'hospital' as const, govIdx: 9, address: 'شارع التليفزيون، الأقصر', phone: '+20952387400', license: 'EG-FAC-HS-014' },
  { id: 'fac-nasrcity-cl-01', name: 'مركز مدينة نصر الطبي', nameEn: 'Nasr City Medical Center', type: 'clinic' as const, govIdx: 1, address: 'شارع عباس العقاد، مدينة نصر', phone: '+20222745123', license: 'EG-FAC-CL-015' },
  { id: 'fac-dokki-cl-01', name: 'عيادات الدقي التخصصية', nameEn: 'Dokki Specialty Clinics', type: 'clinic' as const, govIdx: 2, address: 'شارع مصدق، الدقي، الجيزة', phone: '+20233368899', license: 'EG-FAC-CL-016' },
  { id: 'fac-zayed-cl-01', name: 'عيادة الشيخ زايد الحديثة', nameEn: 'Sheikh Zayed Modern Clinic', type: 'clinic' as const, govIdx: 0, address: 'منطقة الشيخ زايد، الإسماعيلية', phone: '+20643351900', license: 'EG-FAC-CL-017' },
  { id: 'fac-smouha-cl-01', name: 'مركز سموحة الطبي', nameEn: 'Smouha Medical Center', type: 'clinic' as const, govIdx: 3, address: 'شارع فوزي معاذ، سموحة، الإسكندرية', phone: '+2034291100', license: 'EG-FAC-CL-018' },
  { id: 'fac-newcairo-cl-01', name: 'عيادات التجمع الخامس الطبية', nameEn: 'New Cairo Care Clinics', type: 'clinic' as const, govIdx: 1, address: 'شارع التسعين الشمالي، القاهرة الجديدة', phone: '+20226183322', license: 'EG-FAC-CL-019' },
  { id: 'fac-mohandessin-cl-01', name: 'مركز المهندسين للرعاية الصحية', nameEn: 'Mohandessin Healthcare Center', type: 'clinic' as const, govIdx: 2, address: 'شارع جامعة الدول العربية، المهندسين', phone: '+20233024455', license: 'EG-FAC-CL-020' },
];

export const PHARMACY_CHAIN_PROFILES = [
  { chain: 'El-Ezaby', ar: 'صيدليات العزبي', hotline: '19600', count: 12 },
  { chain: 'Seif', ar: 'صيدليات سيف', hotline: '19199', count: 11 },
  { chain: '19011', ar: 'صيدليات 19011', hotline: '19011', count: 10 },
  { chain: 'Roushdy', ar: 'صيدليات رشدي', hotline: '19661', count: 10 },
  { chain: 'Delmar & Attalla', ar: 'صيدليات دلمار وعطالله', hotline: '19955', count: 9 },
  { chain: 'Misr Pharmacies', ar: 'صيدليات مصر', hotline: '19110', count: 10 },
  { chain: 'Al-Tersawi', ar: 'صيدليات الطرساوي', hotline: '16199', count: 8 },
  { chain: 'Care Pharmacies', ar: 'صيدليات كير', hotline: '16448', count: 8 },
  { chain: 'Al-Fouad', ar: 'صيدليات الفؤاد', hotline: '16908', count: 6 },
  { chain: 'Al-Dawaa Egypt', ar: 'صيدليات الدواء مصر', hotline: '16770', count: 6 },
  { chain: 'Independent', ar: 'صيدلية مستقلة', hotline: '123', count: 10 },
];

export const INDEPENDENT_PHARMACY_NAMES: Array<[string, string]> = [
  ['صيدلية الأمل المركزي', 'Al-Amal Central Pharmacy'],
  ['صيدلية الشفاء', 'Al-Shifa Pharmacy'],
  ['صيدلية النور', 'Al-Nour Pharmacy'],
  ['صيدلية الحياة', 'Al-Hayah Pharmacy'],
  ['صيدلية قناة السويس', 'Suez Canal Pharmacy'],
  ['صيدلية الرحمة', 'Al-Rahma Pharmacy'],
  ['صيدلية الفجر', 'Al-Fagr Pharmacy'],
  ['صيدلية السلام', 'Al-Salam Pharmacy'],
  ['صيدلية الإيمان', 'Al-Eman Pharmacy'],
  ['صيدلية المدينة', 'Al-Madina Pharmacy'],
];

export const AMBULANCE_STATIONS = [
  { id: 'fac-amb-ism-01', unitCode: 'AMB-ISM-01', govIdx: 0, kind: 'ambulance_station' as const, facType: 'ambulance_service' as const, nameAr: 'إسعاف الإسماعيلية الرئيسي', nameEn: 'Ismailia Main Ambulance Station', addressAr: 'شارع شبين الكوم، الإسماعيلية', phone: '+20643910123' },
  { id: 'fac-er-scu-01', unitCode: 'AMB-ISM-02', govIdx: 0, kind: 'er_hospital' as const, facType: 'hospital' as const, nameAr: 'طوارئ مستشفى جامعة قناة السويس', nameEn: 'Suez Canal University Hospital ER', addressAr: 'الطريق الدائري، الإسماعيلية', phone: '+20643208123' },
  { id: 'fac-er-ism-01', unitCode: 'AMB-ISM-03', govIdx: 0, kind: 'er_hospital' as const, facType: 'hospital' as const, nameAr: 'طوارئ مستشفى الإسماعيلية العام', nameEn: 'Ismailia General Hospital ER', addressAr: 'شارع محمد علي، الإسماعيلية', phone: '+20643914123' },
  { id: 'fac-kasr-er-01', unitCode: 'AMB-CAI-01', govIdx: 1, kind: 'ambulance_station' as const, facType: 'ambulance_service' as const, nameAr: 'إسعاف القاهرة — رمسيس / القصر العيني', nameEn: 'Cairo Ramses Ambulance & ER Unit', addressAr: 'ميدان رمسيس / شارع القصر العيني، القاهرة', phone: '+20223654100' },
  { id: 'fac-amb-giz-01', unitCode: 'AMB-GIZ-01', govIdx: 2, kind: 'ambulance_station' as const, facType: 'ambulance_service' as const, nameAr: 'إسعاف الجيزة المركزي', nameEn: 'Giza Central Ambulance Station', addressAr: 'ميدان الجيزة، الجيزة', phone: '+20235720123' },
  { id: 'fac-amb-alx-01', unitCode: 'AMB-ALX-01', govIdx: 3, kind: 'ambulance_station' as const, facType: 'ambulance_service' as const, nameAr: 'إسعاف الإسكندرية الرئيسي', nameEn: 'Alexandria Main Ambulance Station', addressAr: 'شارع الحرية، سيدي جابر، الإسكندرية', phone: '+2034250123' },
  { id: 'fac-amb-psd-01', unitCode: 'AMB-PSD-01', govIdx: 4, kind: 'ambulance_station' as const, facType: 'ambulance_service' as const, nameAr: 'إسعاف بورسعيد المركزي', nameEn: 'Port Said Central Ambulance Station', addressAr: 'حي الشرق، بورسعيد', phone: '+20663230123' },
  { id: 'fac-amb-suz-01', unitCode: 'AMB-SUZ-01', govIdx: 5, kind: 'ambulance_station' as const, facType: 'ambulance_service' as const, nameAr: 'إسعاف السويس الرئيسي', nameEn: 'Suez Main Ambulance Station', addressAr: 'شارع الجيش، السويس', phone: '+20623330123' },
  { id: 'fac-amb-mns-01', unitCode: 'AMB-MNS-01', govIdx: 6, kind: 'ambulance_station' as const, facType: 'ambulance_service' as const, nameAr: 'إسعاف المنصورة المركزي', nameEn: 'Mansoura Central Ambulance Station', addressAr: 'شارع الجمهورية، المنصورة', phone: '+20502200123' },
  { id: 'fac-amb-tnt-01', unitCode: 'AMB-TNT-01', govIdx: 7, kind: 'ambulance_station' as const, facType: 'ambulance_service' as const, nameAr: 'إسعاف طنطا المركزي', nameEn: 'Tanta Central Ambulance Station', addressAr: 'شارع الجيش، طنطا', phone: '+20403330123' },
];
