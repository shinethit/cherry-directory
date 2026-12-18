// v9.45: market-day cycle + Myanmar public holidays for the
// calendar overlays. Same verified dataset as NgweSarYin v7.6.100
// (one source, no divergent copy):
// - Market cycle: anchor 2025-01-01 = ရွှေညောင်, mod 5, never
//   pauses; verified vs the printed 2027 regional market-day
//   calendar and 365/365 rows of the printed-checked 2027 CSV.
// - Holidays: embedded official 2026 + 2027 lists (2027 State
//   Gazette via Eleven Media: 32 dated days + Eid al-Adha and
//   Deepavali to be announced — never guessed; 2026 cross-checked
//   timeanddate + CalendarHours, Eid al-Adha 2026-05-28 and
//   Deepavali 2026-11-08 per official notices). Outside the
//   embedded years only certain rules are derived (fixed dates,
//   full-moon holidays, Thingyan core, National Day, Kayin New
//   Year); bridge/announced days (Chinese New Year, Eid, Deepavali,
//   Good Friday, extra days) never appear outside embedded years.

import { myanmarDateFor, thingyanYearTurn } from './myanmarCalendar'

// ── Market day ──────────────────────────────────────────────────
export const MARKET_TOWNS_MY = ['ရွှေညောင်', 'ညောင်ရွှေ', 'ဟိုပုံး', 'တောင်ကြီး', 'တောင်နီ']
export const MARKET_TOWNS_EN = ['Shwe Nyaung', 'Nyaung Shwe', 'Hopone', 'Taunggyi', 'Taung Ni']
export const TAUNGGYI_INDEX = 3

const ANCHOR_UTC = Date.UTC(2025, 0, 1) // 2025-01-01 = ရွှေညောင်

// Town index 0–4 for a Gregorian date (month 1–12). UTC day
// arithmetic only — device timezone can never shift the cycle.
export function marketTownIndex(gy, gm, gd) {
  const days = Math.round((Date.UTC(gy, gm - 1, gd) - ANCHOR_UTC) / 86400000)
  return ((days % 5) + 5) % 5
}

export function marketTownName(gy, gm, gd, isMy) {
  return (isMy ? MARKET_TOWNS_MY : MARKET_TOWNS_EN)[marketTownIndex(gy, gm, gd)]
}

// Selected-day panel name: the fifth town carries its full name
// တောင်နီ/မိုင်းသောက် in Myanmar; cells show တောင်နီ only.
export function marketTownPanelName(gy, gm, gd, isMy) {
  const idx = marketTownIndex(gy, gm, gd)
  if (idx === 4) return isMy ? 'တောင်နီ/မိုင်းသောက်' : 'Taung Ni / Mine Thauk'
  return (isMy ? MARKET_TOWNS_MY : MARKET_TOWNS_EN)[idx]
}

// ── Public holidays ─────────────────────────────────────────────
// Embedded official lists. Key 'MM-DD' → [nameMy, nameEn].
const HOLIDAYS_2026 = {
  '01-01': ['နိုင်ငံတကာနှစ်သစ်ကူးနေ့', "International New Year's Day"],
  '01-02': ['နိုင်ငံတကာနှစ်သစ်ကူးနေ့ (အပိုပိတ်ရက်)', "International New Year's Day (additional holiday)"],
  '01-04': ['လွတ်လပ်ရေးနေ့', 'Independence Day'],
  '02-12': ['ပြည်ထောင်စုနေ့', 'Union Day'],
  '02-13': ['ပြည်ထောင်စုနေ့ (အပိုပိတ်ရက်)', 'Union Day (additional holiday)'],
  '02-16': ['တရုတ်နှစ်သစ်ကူးနေ့ (အပိုပိတ်ရက်)', 'Chinese New Year (additional holiday)'],
  '02-17': ['တရုတ်နှစ်သစ်ကူးနေ့', 'Chinese New Year'],
  '03-02': ['တောင်သူလယ်သမားနေ့ / တပေါင်းလပြည့်နေ့', "Peasants' Day / Full Moon Day of Tabaung"],
  '03-27': ['တပ်မတော်နေ့', 'Armed Forces Day'],
  '04-03': ['သောကြာနေ့ကြီး', 'Good Friday'],
  '04-11': ['သင်္ကြန်ရုံးပိတ်ရက်', 'Thingyan holiday'],
  '04-12': ['သင်္ကြန်ရုံးပိတ်ရက်', 'Thingyan holiday'],
  '04-13': ['သင်္ကြန်အကြိုနေ့', 'Thingyan Eve'],
  '04-14': ['သင်္ကြန်အကျနေ့', 'Thingyan Day'],
  '04-15': ['သင်္ကြန်အကြတ်နေ့', 'Thingyan Day'],
  '04-16': ['သင်္ကြန်အတက်နေ့', 'Thingyan Day'],
  '04-17': ['နှစ်ဆန်းတစ်ရက်နေ့', "Myanmar New Year's Day"],
  '04-18': ['သင်္ကြန်ရုံးပိတ်ရက်', 'Thingyan holiday'],
  '04-19': ['သင်္ကြန်ရုံးပိတ်ရက်', 'Thingyan holiday'],
  '04-30': ['ကဆုန်လပြည့်နေ့', 'Full Moon Day of Kason'],
  '05-01': ['အလုပ်သမားနေ့', 'Labour Day'],
  '05-28': ['ကုရ်ဘာနီအစ်နေ့', 'Eid al-Adha'],
  '07-19': ['အာဇာနည်နေ့', "Martyrs' Day"],
  '07-29': ['ဝါဆိုလပြည့်နေ့', 'Full Moon Day of Waso'],
  '10-25': ['သီတင်းကျွတ်လပြည့်နေ့ (အပိုပိတ်ရက်)', 'Full Moon Day of Thadingyut (additional holiday)'],
  '10-26': ['သီတင်းကျွတ်လပြည့်နေ့', 'Full Moon Day of Thadingyut'],
  '10-27': ['သီတင်းကျွတ်လပြည့်နေ့ (အပိုပိတ်ရက်)', 'Full Moon Day of Thadingyut (additional holiday)'],
  '11-08': ['ဒီပါဝလီနေ့', 'Deepavali'],
  '11-23': ['တန်ဆောင်မုန်းလပြည့်နေ့ (အပိုပိတ်ရက်)', 'Full Moon Day of Tazaungmone (additional holiday)'],
  '11-24': ['တန်ဆောင်မုန်းလပြည့်နေ့', 'Full Moon Day of Tazaungmone'],
  '12-04': ['အမျိုးသားနေ့', 'National Day'],
  '12-25': ['ခရစ္စမတ်နေ့', 'Christmas Day'],
}

const HOLIDAYS_2027 = {
  '01-01': ['နိုင်ငံတကာနှစ်သစ်ကူးနေ့', "International New Year's Day"],
  '01-04': ['လွတ်လပ်ရေးနေ့', 'Independence Day'],
  '01-08': ['ကရင်နှစ်သစ်ကူးနေ့', 'Kayin New Year Day'],
  '02-07': ['တရုတ်နှစ်သစ်ကူးနေ့', 'Chinese New Year'],
  '02-12': ['ပြည်ထောင်စုနေ့', 'Union Day'],
  '03-01': ['တောင်သူလယ်သမားနေ့ (အပိုပိတ်ရက်)', "Peasants' Day (additional holiday)"],
  '03-02': ['တောင်သူလယ်သမားနေ့', "Peasants' Day"],
  '03-22': ['တပေါင်းလပြည့်နေ့', 'Full Moon Day of Tabaung'],
  '03-27': ['တပ်မတော်နေ့', 'Armed Forces Day'],
  '04-10': ['သင်္ကြန်ရုံးပိတ်ရက်', 'Thingyan holiday'],
  '04-11': ['သင်္ကြန်ရုံးပိတ်ရက်', 'Thingyan holiday'],
  '04-12': ['သင်္ကြန်ရုံးပိတ်ရက်', 'Thingyan holiday'],
  '04-13': ['သင်္ကြန်အကြိုနေ့', 'Thingyan Eve'],
  '04-14': ['သင်္ကြန်အကျနေ့', 'Thingyan Day'],
  '04-15': ['သင်္ကြန်အကြတ်နေ့', 'Thingyan Day'],
  '04-16': ['သင်္ကြန်အတက်နေ့', 'Thingyan Day'],
  '04-17': ['နှစ်ဆန်းတစ်ရက်နေ့', "Myanmar New Year's Day"],
  '04-18': ['သင်္ကြန်ရုံးပိတ်ရက်', 'Thingyan holiday'],
  '05-01': ['အလုပ်သမားနေ့', 'Labour Day'],
  '05-20': ['ကဆုန်လပြည့်နေ့', 'Full Moon Day of Kason'],
  '05-21': ['ကဆုန်လပြည့်နေ့ (အပိုပိတ်ရက်)', 'Full Moon Day of Kason (additional holiday)'],
  '07-18': ['ဝါဆိုလပြည့်နေ့', 'Full Moon Day of Waso'],
  '07-19': ['အာဇာနည်နေ့', "Martyrs' Day"],
  '10-14': ['သီတင်းကျွတ်လပြည့်နေ့ (အပိုပိတ်ရက်)', 'Full Moon Day of Thadingyut (additional holiday)'],
  '10-15': ['သီတင်းကျွတ်လပြည့်နေ့', 'Full Moon Day of Thadingyut'],
  '10-16': ['သီတင်းကျွတ်လပြည့်နေ့ (အပိုပိတ်ရက်)', 'Full Moon Day of Thadingyut (additional holiday)'],
  '11-13': ['တန်ဆောင်မုန်းလပြည့်နေ့', 'Full Moon Day of Tazaungmone'],
  '11-22': ['အမျိုးသားအောင်ပွဲနေ့ (အပိုပိတ်ရက်)', 'National Victory Day (additional holiday)'],
  '11-23': ['အမျိုးသားအောင်ပွဲနေ့', 'National Victory Day'],
  '12-25': ['ခရစ္စမတ်နေ့', 'Christmas Day'],
  '12-27': ['ကရင်နှစ်သစ်ကူးနေ့ (အပိုပိတ်ရက်)', 'Kayin New Year Day (additional holiday)'],
  '12-28': ['ကရင်နှစ်သစ်ကူးနေ့', 'Kayin New Year Day'],
}

export const EMBEDDED_HOLIDAYS = { 2026: HOLIDAYS_2026, 2027: HOLIDAYS_2027 }

// Fixed Gregorian holidays derived in every non-embedded year.
const FIXED_DERIVED = {
  '01-01': ['နိုင်ငံတကာနှစ်သစ်ကူးနေ့', "International New Year's Day"],
  '01-04': ['လွတ်လပ်ရေးနေ့', 'Independence Day'],
  '02-12': ['ပြည်ထောင်စုနေ့', 'Union Day'],
  '03-02': ['တောင်သူလယ်သမားနေ့', "Peasants' Day"],
  '03-27': ['တပ်မတော်နေ့', 'Armed Forces Day'],
  '05-01': ['အလုပ်သမားနေ့', 'Labour Day'],
  '07-19': ['အာဇာနည်နေ့', "Martyrs' Day"],
  '12-25': ['ခရစ္စမတ်နေ့', 'Christmas Day'],
}

// Full-moon holidays by Myanmar month index (Tabaung 12, Kason 2,
// Waso 4 — ဒုဝါဆို in watat years, Thadingyut 7, Tazaungmone 8).
const FULL_MOON_HOLIDAYS = {
  12: ['တပေါင်းလပြည့်နေ့', 'Full Moon Day of Tabaung'],
  2: ['ကဆုန်လပြည့်နေ့', 'Full Moon Day of Kason'],
  4: ['ဝါဆိုလပြည့်နေ့', 'Full Moon Day of Waso'],
  7: ['သီတင်းကျွတ်လပြည့်နေ့', 'Full Moon Day of Thadingyut'],
  8: ['တန်ဆောင်မုန်းလပြည့်နေ့', 'Full Moon Day of Tazaungmone'],
}

function derivedHolidayNames(gy, gm, gd) {
  const names = []
  const key = `${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`
  if (FIXED_DERIVED[key]) names.push(FIXED_DERIVED[key])

  const md = myanmarDateFor(gy, gm, gd)
  if (md.phase === 'full' && FULL_MOON_HOLIDAYS[md.monthIndex]) {
    names.push(FULL_MOON_HOLIDAYS[md.monthIndex])
  }
  // National Day = Tazaungmone waning 10.
  if (md.monthIndex === 8 && md.phase === 'waning' && md.day === 10) {
    names.push(['အမျိုးသားနေ့', 'National Day'])
  }
  // Kayin New Year = Pyatho waxing 1.
  if (md.monthIndex === 10 && md.phase === 'waxing' && md.day === 1) {
    names.push(['ကရင်နှစ်သစ်ကူးနေ့', 'Kayin New Year Day'])
  }
  // Thingyan core: year turn + the 4 days before it.
  if (gm === 4) {
    const turnDay = Number(thingyanYearTurn(gy).slice(8, 10))
    const core = {
      [turnDay - 4]: ['သင်္ကြန်အကြိုနေ့', 'Thingyan Eve'],
      [turnDay - 3]: ['သင်္ကြန်အကျနေ့', 'Thingyan Day'],
      [turnDay - 2]: ['သင်္ကြန်အကြတ်နေ့', 'Thingyan Day'],
      [turnDay - 1]: ['သင်္ကြန်အတက်နေ့', 'Thingyan Day'],
      [turnDay]: ['နှစ်ဆန်းတစ်ရက်နေ့', "Myanmar New Year's Day"],
    }
    if (core[gd]) names.push(core[gd])
  }
  return names
}

// Holiday name for a Gregorian date, or null. Embedded years use
// the official list only; other years use the derived certain
// rules. Several holidays on one day join with ' / '.
export function holidayNameFor(gy, gm, gd, isMy) {
  const embedded = EMBEDDED_HOLIDAYS[gy]
  if (embedded) {
    const key = `${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`
    const entry = embedded[key]
    return entry ? entry[isMy ? 0 : 1] : null
  }
  const names = derivedHolidayNames(gy, gm, gd)
  if (names.length === 0) return null
  const seen = []
  for (const pair of names) {
    const name = pair[isMy ? 0 : 1]
    if (!seen.includes(name)) seen.push(name)
  }
  return seen.join(' / ')
}

export function isPublicHoliday(gy, gm, gd) {
  return holidayNameFor(gy, gm, gd, true) !== null
}

// ── Overlay chip preferences ────────────────────────────────────
// v9.49: six tap chips. Market / Myanmar / holidays / ဥပုသ် default
// ON; the two traditional-belief chips (ရက်ရာဇာ/ပြဿဒါး,
// နဂါးခေါင်း) default OFF. A stored 9.45 three-key value keeps its
// three choices and takes the new defaults for the rest;
// corrupt/absent storage falls back to the defaults.
export const DEFAULT_CALENDAR_OVERLAYS = {
  market: true, myanmar: true, holidays: true,
  sabbath: true, yatYaza: false, naga: false,
}

export function parseCalendarOverlays(raw) {
  try {
    if (!raw) return { ...DEFAULT_CALENDAR_OVERLAYS }
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_CALENDAR_OVERLAYS }
    const next = { ...DEFAULT_CALENDAR_OVERLAYS }
    for (const key of Object.keys(DEFAULT_CALENDAR_OVERLAYS)) {
      if (typeof parsed[key] === 'boolean') next[key] = parsed[key]
    }
    return next
  } catch {
    return { ...DEFAULT_CALENDAR_OVERLAYS }
  }
}
