// v9.50: copied exactly from SSSPS (Private School App) build-2442 src/data/privateColleges.ts — same 72 rows, user order 2026-12-19 to reuse existing data.
// v24.40: private colleges (ပုဂ္ဂလိကကောလိပ်များ) — the Ministry of
// Education list, bundled so it works offline. Separate from the Shan
// South member schools and from the nationwide school list; counts are
// never mixed.
//
// SOURCE (only source): a Chrome print of the ministry page
// https://www.moe.gov.mm/my/node/5354 retrieved 2026-12-18 (6 pages,
// ပုဂ္ဂလိကကောလိပ်အဖြစ်ဖွင့်လှစ်ခွင့်ပြုထားသော ကျောင်းစာရင်း).
// Columns: စဉ် / ပုဂ္ဂလိကကောလိပ်အမည် / လက်ရှိကျောင်းလိပ်စာ /
// ဖွင့်လှစ်ခွင့်ပြုသည့် ကာလ. Every one of the 72 rows was read against the page image;
// names and addresses are as printed, ministry spellings included
// (e.g. "Compond", "Tourrism"). Only print artefacts were undone:
// words split across a line wrap are rejoined, "3 rd" is "3rd", and a
// trailing ၊ at the very end of an address is dropped.
//
// v24.41: that print was clipped at the right edge, so v24.40 could
// show only each period's start. The full periods below were then read
// on screen from the ministry page itself (same URL, 2026-12-18) and
// cross-checked row by row against the print's names (1 GUSTO, 39 PSM,
// 48 အယ်လ်ဘီယူအင်တာ, 61 AIM, 63 MAHAR, 68 GUARANTEE, 69 International
// Leadership, 70 Manee Rattana, 72 ACUMEN — all exact), including the
// page's own spacing (rows 63 and 68-72 have no space before အထိ).
// Periods are shown exactly as the ministry page shows them; no college
// is labelled expired or current. The ministry page shows no update date.
//
// No region/state filter: rows 63-72 state only a township (69 states
// Naypyidaw), so a region for them would be inference, not source.
// Search covers name, address and township instead.
export const PRIVATE_COLLEGES_SOURCE_URL = 'https://www.moe.gov.mm/my/node/5354';
export const PRIVATE_COLLEGES_RETRIEVED = '၂၀၂၆-၁၂-၁၈';

export const PRIVATE_COLLEGES = [
  { serial: 1, name: 'GUSTO College', address: 'အမှတ်(၂၁၆)(၂/ဘီ)Times City Complex, ကျွန်းတောလမ်းနှင့် ဟံသာဝတီလမ်းကြား၊ (၇)ရပ်ကွက်၊ ကမာရွတ်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 2, name: 'RVi College', address: 'အမှတ်(၆၂)၊ ချင်းတွင်းလမ်း၊ ကမာရွတ်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 3, name: 'AU MIT Myanmar College', address: 'အမှတ်(၁၃၅(က))၊ သံလွင်လမ်း၊ ၁၀ ရပ်ကွက်၊ ကမာရွတ်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 4, name: 'AUSTON College', address: 'အမှတ် ၁၇/၁၈၊ ကျွန်းတောလမ်း၊ Junction Square Compond၊ ကမာရွတ်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 5, name: 'PIU College', address: 'အမှတ် (၄၇)၊ (၄၈)၊ (၄၉)၊ ပါရမီလမ်း၊ (၁၆) ရပ်ကွက်၊ လှိုင်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 6, name: 'Info Myanmar College', address: 'အမှတ် (၅၀၇)/၇၊ ပြည်ရိပ်သာလမ်း၊ (၈) ရပ်ကွက်၊ ကမာရွတ်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 7, name: 'NMA College', address: 'အမှတ် (S/၃၉)၊ (၄)ရက်ကွက်၊ ရွှေသရဖီရိပ်မွန်အိမ်ရာ၊ ဘုရင့်နောင်လမ်း၊ ကမာရွတ်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 8, name: 'Y-MAX College', address: 'အမှတ်၃၄၊ သီရိမင်္ဂလာ ၅လမ်း၊ ပြည်ရိပ်မွန်အိမ်ရာ၊ ဗဟိုလမ်းအနီး၊ (၇) ရက်ကွက်၊ ကမာရွတ်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 9, name: 'KBTC College', address: 'အမှတ် (၂၈၇)၊ ပြည်လမ်း၊ မြေနီရပ်ကွက်၊ စမ်းချောင်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 10, name: 'Strategy First International College (1)', address: 'အမှတ်(၈)၊ မြေညီထပ်၊ ပန်းခြံတာဝါ၊ ဓမ္မစေတီလမ်းနှင့် ဗားကရာလမ်းထောင့်၊ စမ်းချောင်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 11, name: 'Strategy First International College (2)', address: 'အမှတ်(၂၃၉)၊ ပြည်လမ်းနှင့် စမ်းချောင်းလမ်း ထောင့်၊ စမ်းချောင်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 12, name: 'Strategy First International College (3)', address: 'အမှတ်(၂၃၇)၊ဦးဝိစာရလမ်း နှင့်ဓမ္မစေတီလမ်းထောင့်၊ စမ်းချောင်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 13, name: 'Victoria Unity College (VUC)', address: 'အမှတ်(၁၉)(B)၊ ဦးထွန်းမြတ်လမ်း၊ နတ်မောက်ရပ်ကွက်၊ တာမွေမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 14, name: 'Legacy International College', address: 'အမှတ်-၄၅၊ တော်ဝင်စင်တာ (ဒ-ထပ်)၊ ပြည်လမ်း၊ ဒဂုံမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 15, name: 'Myanmar Imperial College', address: 'အမှတ်(၁)၊ ဈေးမြောက်လမ်း၊ ဘုရားကြီးရပ်ကွက်၊ ဒဂုံမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 16, name: 'Myanmar Creative International College (MCIC)', address: 'တိုက်(၅)၊ ဘုန်းကြီးလမ်း၊ လမ်းသစ်ရိပ်သာ၊ (၁၁)ရပ်ကွက်၊ လမ်းမတော်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 17, name: 'MST College', address: 'အမှတ်၅၊ ယောမင်းကြီးလမ်း၊ ဒဂုံမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 18, name: 'ဂျိူးဇက်ပညာရေး ကောလိပ်', address: 'အမှတ်၇၃၉၊ ပုဂံလမ်းသွယ်(၁)၊ ၁၂၃ရပ်ကွက်၊ ဒဂုံမြို့သစ်(အရှေ့ပိုင်း)မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 19, name: 'STI Myanmar College', address: 'Building (10), MICT Park, ၁၂ ရပ်ကွက်၊ လှိုင်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 20, name: 'KBTC College', address: 'အမှတ် ၁၁၄-A၊ ကမ္ဘာအေးဘုရားလမ်း၊ ဆရာစံရပ်ကွက်၊ ဗဟန်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 21, name: 'Youth International College', address: 'အမှတ်၄၇/A၊ ကိုယ့်မင်းကိုယ်ချင်းလမ်း၊ ဗဟန်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 22, name: 'DBU International College', address: 'အမှတ်(၅၈)၊ မြန်မာ့ဂုဏ်ရည်အိမ်ရာစီမံကိန်း၊ အထက်ပန်းဆိုးတန်းလမ်း၊ ကန်/တောင်ရပ်ကွက်၊ မင်္ဂလာတောင်ညွန့်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 23, name: 'RI IT College', address: '၅၊ယုဇနလမ်း၊ သာယာကုန်းရပ်ကွက်၊ မင်္ဂလာတောင်ညွန့်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 24, name: 'Chindwin Technological College', address: 'အမှတ်-၅/က၊ မြန်မာအင်ဂျင်နီယာကောင်စီ၊ ခရေပင်လမ်းနှင့် မင်းရဲကျော်စွာလမ်းထောင့်၊ လမ်းမတော်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 25, name: 'Taxila College', address: 'အမှတ် ၁၅၊ လမ်းသစ်ရိပ်သာ၊ လမ်းသစ်လမ်းနှင့် ဘုန်းကြီးလမ်းကြား၊ လမ်းမတော်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 26, name: 'STI Myanmar College', address: 'အမှတ်(၃၇၇)၊ ရွှေဘုံသာအထက်လမ်း၊ ၅ရပ်ကွက်၊ ပန်းပဲတန်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 27, name: 'MIBA College', address: 'အမှတ် (၃၇)၊ ပြည်လမ်း၊ (၆) ရပ်ကွက်၊ မရမ်းကုန်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 28, name: 'Myanmar Noble College', address: 'အမှတ်(၃၃/အေ)၊ ပဒုမ္မာလမ်း၊၂၄ ရပ်ကွက်၊ သင်္ဃန်းကျွန်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 29, name: 'KMD College', address: 'အမှတ်(၃၃၁)၊ ပြည်လမ်း၊ စမ်းချောင်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 30, name: 'Shin Rai International Vocational College', address: 'အမှတ်၁၅၀/B၊ တက္ကသိုလ်ရိပ်သာလမ်းသစ်၊ ဗဟန်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 31, name: 'BIY College', address: 'အမှတ်(၂၇)၊မြေညီထပ်၊ အဆောင်(E)၊ ပုလဲကွန်ဒို၊ ကမ္ဘာအေးဘုရားလမ်း၊ ဗဟန်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 32, name: 'AIE College', address: '၂၄/C-1(၇)မိုင်၊ ပြည်သူလမ်း၊ မရမ်းကုန်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 33, name: 'Myanmar Management International College', address: 'အမှတ်-၁၀၇၇၊ ကုန်းဘောင်(၁၁)လမ်း၊ တောင်ဥက္ကလာပမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 34, name: 'Myanmar International Business College', address: 'အခန်း(၀၂-၀၆)၊ ဆူးလေ Squareဒုတိယထပ်၊ ဆူးလေဘုရားလမ်း၊ ကျောက်တံတားမြို့နယ် ၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 35, name: 'M Hospitality & Tourrism International College', address: 'အမှတ်-၂၆၈-၅လွှာ၊ ဒဂုံစင်တာ(၂)၊ ပြည်လမ်း၊ စမ်းချောင်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 36, name: 'SMEBI International College', address: 'အမှတ် ၈၄၃၊ ကျော်သူ၂၃လမ်း၊ (၉)ရပ်ကွက်၊ တောင်ဥက္ကလာပမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 37, name: 'YIUS', address: 'Building (7), Room (2,4,8)MICT Park, လှိုင်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 38, name: 'Compu Tech ICT College', address: 'Building (9), 4 Floor, MICT Park, လှိုင်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 39, name: 'PSM International College', address: 'No.4056, 3rd Floor, Taw Win Center Shopping Mall, Pyay Road, ဒဂုံမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 40, name: 'FEG College', address: 'ဒုတိယထပ်၊၃၈လမ်း၊ ဈေးပလာဇာ၊ ဆိပ်ကမ်းသာလမ်း၊ ကျောက်တံတားမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 41, name: 'Twinkle College', address: '၂၉(C)၊ဓမ္မာရုံလမ်း၊ စမ်းချောင်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 42, name: 'Matrix College of Professionals', address: 'No-275A, 267,6th Floor, Redhill Tower, ပြည်လမ်း၊ စမ်းချောင်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 43, name: 'ATBC International College', address: 'အမှတ် ၁၂၀၃(က)၊ ကုန်းဘောင်လမ်း၊ ၆ ရပ်ကွက်၊ တောင်ဥက္ကလာပမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 44, name: 'MYANMAR CREATIVE TECHNOLOGY COLLEGE -MCTC', address: 'အမှတ်၁၂၅၊၄၂လမ်း၊ ဗိုလ်တစ်ထောင်မြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 45, name: 'Guarantee International College', address: 'B17- 18 ၊ ရတနာလမ်း၊ မလိခအိမ်ရာရပ်ကွက်၊ သင်္ဃန်းကျွန်းမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 46, name: 'British United College', address: 'S-25၊ ဦးချစ်မောင်အိမ်ယာ၊ တာမွေမြို့နယ်၊ ရန်ကုန်တိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 47, name: 'မြန်မာ့စီးပွားရေးစီမံခန့်ခွဲမှုပညာ ကောလိပ်', address: '၆၃(C)၊ ၂၇×၂၈ လမ်းကြား၊ ချမ်းအေးသာစံမြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 48, name: 'အယ်လ်ဘီယူအင်တာ နေရှင်နယ် ကောလိပ်', address: '၆၄လမ်း၊ ၃၁×၃၂ လမ်းကြား၊ ချမ်းအေးသာစံမြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 49, name: 'STI Myanmar College', address: '(၃/စ) (မ-၂၃)၊ ၆၅×၆၆လမ်းကြား၊ ၁၀၁×၁၀၂လမ်းကြား၊ မြို့သစ်(၁)၊ ချမ်းမြသာစည်မြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 50, name: 'STI Health Science College', address: '(၃/စ) (မ-၂၃)၊ ၆၅×၆၆လမ်း ကြား၊ ၁၀၁×၁၀၂လမ်းကြား၊ မြို့သစ်(၁)၊ ချမ်းမြသာစည်မြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 51, name: 'ချင်းတွင်းနည်းပညာ ကောလိပ်', address: 'Block(1), Unit(19)၊ ၇၃လမ်း၊ မင်္ဂလာမန္တလေး၊ ၁၀၆×၁၀၇လမ်းကြား၊ ချမ်းမြသာစည်မြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 52, name: 'Strategy First International College Mandalay', address: '၇၃ လမ်း၊ သဇင်နှင့် ငုရွှေဝါလမ်းထောင့်၊ Block (4) Unit 8၊ Block (3) Unit 2၊ မင်္ဂလာမန္တလေးအိမ်ရာ၊ ချမ်းမြသာစည်မြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 53, name: 'NVL College', address: 'အမှတ်(စ/၆-၂၄+၂၅)၊ ၆၈လမ်း၊ ၁၀၈×၁၀၉ကြား၊ ချမ်းမြသာစည်မြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 54, name: 'MIBA College', address: 'Block 2, Unit 6, ၇၃လမ်း, မင်္ဂလာမန္တလေးအိမ်ယာ၊ ချမ်းမြသာစည်မြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 55, name: 'AU MIT MYANMAR College', address: 'Block 5၊ Unit 7၊ မင်္ဂလာမန္တလေး၊ ၇၃လမ်း၊ ချမ်းမြသာစည်မြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 56, name: 'AUSTON College', address: 'Block 6, Unit 6၊ Wood Street၊ မင်္ဂလာမန္တလေး၊ ၇၃လမ်း၊ ချမ်းမြသာစည်မြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 57, name: 'iNet College', address: 'အမှတ်(မ-၂၂/၉)၊ ၆၆(A)လမ်း၊ သိပ္ပံလမ်းနှင့်၄၃လမ်းကြား၊ မဟာအောင်မြေမြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 58, name: 'Continuous Learning College', address: 'အမှတ်(၁၁၁)၊ ၈၁လမ်းနှင့်၃၆လမ်းဒေါင့်၊ မဟာအောင်မြေမြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 59, name: 'New Next College', address: 'Block(5), Unit(10)၊ မင်္ဂလာမန္တလေး၊ ၇၃လမ်း၊ ချမ်းမြသာစည်မြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 60, name: 'Brain Box Acumen School of Management College', address: 'တ-၁/၂၆၊ ၆၅လမ်း၊ ၁၀၂(အေ)လမ်း× ၁၀၃လမ်း ကြား၊ ချမ်းမြသာစည်မြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 61, name: 'AIM International College', address: 'ရာဇာစီးပွားရေးစင်တာ၊ ပထမထပ်၊ ၇၁ နှင့် ၇၂ လမ်းကြား၊ ၃၉ လမ်း၊ မဟာအောင်မြေမြို့နယ်၊ မန္တလေးတိုင်းဒေသကြီး', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 62, name: 'Chindwin College', address: 'အမှတ် ၅၇/ ၁၆၊ မြတ်ရတနာလမ်း၊ ရေအေးကွင်းရပ်၊ တောင်ကြီးမြို့နယ်၊ ရှမ်းပြည်နယ် (တောင်ပိုင်း)', period: '၁၀-၉-၂၀၂၄ မှ ၉-၉-၂၀၂၆ အထိ' },
  { serial: 63, name: 'MAHAR International College', address: 'မ(၂၄) ၊ ၆၇လမ်း၊ ၁၀၁x၁၀၂လမ်းကြား၊ ချမ်းမြသာစည်မြို့နယ်', period: '၁၁-၂-၂၀၂၆ မှ ၁၀-၂-၂၀၃၁အထိ' },
  { serial: 64, name: 'M.S.T College', address: 'Block-4, Unit-18, Block-2, Unit-3, Bet 107stx106st, New Ocean, Mingalar Mandalay , ချမ်းမြသာစည်မြို့နယ်', period: '၁၁-၂-၂၀၂၆ မှ ၁၀-၂-၂၀၃၁ အထိ' },
  { serial: 65, name: 'STI Health & Science College', address: 'အဆောင်(၁၀), PHASE III MICT Park, လှိုင်တက္ကသိုလ်ဝင်း, လှိုင်မြို့နယ်', period: '၁၁-၂-၂၀၂၆ မှ ၁၀-၂-၂၀၃၁ အထိ' },
  { serial: 66, name: 'SML College', address: 'အမှတ်(၆၈၁)၊ ၁၀မိုင်-MAC Tower, ပြည်လမ်း၊ အင်းစိန်မြို့နယ်', period: '၁၁-၂-၂၀၂၆ မှ ၁၀-၂-၂၀၃၁ အထိ' },
  { serial: 67, name: 'WisdomC College', address: 'အမှတ်(၁-က/၂)၊ ပေါ်ဆန်းမွှေးလမ်း၊ သုဝဏ္ဏ (၂၉)ရပ်ကွက်၊ သင်္ကန်းကျွန်းမြို့နယ်', period: '၂၅-၅-၂၀၂၆ မှ ၂၄-၅-၂၀၃၁ အထိ' },
  { serial: 68, name: 'GUARANTEE International College', address: 'Block 1, Unit 3, Block 4, Unit 1, မင်္ဂလာ မန္တလေး၊ ချမ်းမြသာစည်မြို့နယ်', period: '၁၁-၈-၂၀၂၆ မှ ၁၀-၈-၂၀၂၈အထိ' },
  { serial: 69, name: 'International Leadership College', address: 'အမှတ် ၂၉၃၊ ငုဝါလမ်း၊ သပြေကုန်းရပ်ကွက်၊ ဇမ္ဗူသီရိမြို့နယ်၊ နေပြည်တော်', period: '၁၁-၈-၂၀၂၆ မှ ၁၀-၈-၂၀၂၈အထိ' },
  { serial: 70, name: 'Manee Rattana Vocational and Technical College', address: 'အမှတ်(၁၄၇/က)၊ (၁၃)ရပ်ကွက်၊ မင်္ဂလာလမ်းမကြီး၊ တောင်ဥက္ကလာပမြို့နယ်', period: '၁၁-၈-၂၀၂၆ မှ ၁၀-၈-၂၀၂၈အထိ' },
  { serial: 71, name: 'STAR International College', address: 'အမှတ် ၂၅၂ (က)၊ ဦးဝိစာရလမ်း၊ (၁၀) ရပ်ကွက်၊ ကမာရွတ်မြို့နယ်', period: '၁၁-၈-၂၀၂၆ မှ ၁၀-၈-၂၀၂၈အထိ' },
  { serial: 72, name: 'ACUMEN International College', address: 'Times City Condo၊ ၉ လွှာ၊ Office Tower (1)၊ ကမာရွတ်မြို့နယ်', period: '၁၁-၈-၂၀၂၆ မှ ၁၀-၈-၂၀၂၈အထိ' },
];
