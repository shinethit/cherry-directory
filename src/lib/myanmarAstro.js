// v9.49: Myanmar calendar add-on — ဥပုသ်/အဖိတ် (Sabbath and its
// eve), ရက်ရာဇာ/ပြဿဒါး (Yat Yaza / Pyathada) and နဂါးခေါင်း (Naga
// head direction) for the existing calendar overlays.
//
// ONE source of truth for conversion: this file does NOT re-implement
// Gregorian<->Myanmar conversion. The app's existing
// myanmarCalendar.js (Dr Yan Naing Aye's published mmcal algorithm,
// MIT, (c) 2018 Yan Naing Aye) already converts every date; only the
// researched rule tables live here, expressed over the app's own
// Myanmar date — the same tables NgweSarYin v7.7.43 ships, no
// divergent copy.
//
// Traditional belief, shown for interest only — not science, not
// advice. Table notes (researched 2026-12-18):
// - Pyathada: the Burmese sources consulted agree, including the
//   Wednesday-afternoon (Rahu) case in Waso/Tazaungmone/Tabaung.
// - Yat Yaza: traditions CONFLICT (mnemonic verses and printed
//   calendars differ). Implemented is the best-documented
//   algorithmic table (Yan Naing Aye lineage), which matches the
//   "reciprocal to Pyathada" reading. It must not be presented as
//   the only tradition — the UI carries a traditional-belief ⓘ.
//   This is the household-calendar lunar-month table only.
// - Naga head: agreed across sources (12/1/2 West, 3/4/5 North,
//   6/7/8 East, 9/10/11 South).
// - Deliberate overlap: a Waso-group Wednesday is Yat Yaza AND its
//   afternoon is Pyathada. Both flags are returned; neither cancels
//   the other.
import { myanmarDateFor, myanmarYearType } from './myanmarCalendar'

// Month 1..12 (1 Tagu … 12 Tabaung) from the app's monthIndex.
// First Waso (index 0) counts as Waso (4) — both Waso months share
// the same traditional days in a watat year; late Tagu/Kason keep
// their own month numbers.
export function astroMonth(md) {
  return md.monthIndex === 0 ? 4 : md.monthIndex
}

// Length (29/30) of the Myanmar month a date falls in — the same
// rule myanmarCalendar.js uses internally (30 - index%2, +1 for
// Nayon in a big-watat year; first Waso is 30).
export function myanmarMonthLength(md) {
  const base = 30 - (md.monthIndex % 2)
  return md.monthIndex === 3 && myanmarYearType(md.year) === 'big-watat' ? base + 1 : base
}

// Absolute day of the lunar month, 1..29/30, from phase + phase day.
// Careful: md.day is the day WITHIN the phase (full/new carry 15),
// never the absolute day.
export function myanmarAbsoluteDay(md) {
  if (md.phase === 'waxing') return md.day
  if (md.phase === 'full') return 15
  if (md.phase === 'waning') return 15 + md.day
  return myanmarMonthLength(md) // new moon = last day
}

// ဥပုသ်နေ့: waxing 8, full moon, waning 8, new moon.
// အဖိတ်နေ့: the day before each Sabbath.
export function sabbathFlagsFor(day, monthLength) {
  return {
    isSabbath: day === 8 || day === 15 || day === 23 || day === monthLength,
    isSabbathEve: day === 7 || day === 14 || day === 22 || day === monthLength - 1,
  }
}

// Four month groups by month % 4; weekdays are JS (0=Sun..6=Sat).
//  1 Tagu/Wagaung/Nadaw        Yaza Wed,Fri  Pyathada Thu,Sat
//  2 Kason/Tawthalin/Pyatho    Yaza Thu,Sat  Pyathada Wed,Fri
//  3 Nayon/Thadingyut/Tabodwe  Yaza Tue,Thu  Pyathada Sun,Mon
//  0 Waso/Tazaungmone/Tabaung  Yaza Sun,Wed  Pyathada Tue + Wed afternoon
const YAT_YAZA_JS = { 1: [3, 5], 2: [4, 6], 3: [2, 4], 0: [0, 3] }
const PYATHADA_JS = { 1: [4, 6], 2: [3, 5], 3: [0, 1], 0: [2] }

export function astrologicalDay(month, weekdayJs) {
  if (!Number.isInteger(month) || month < 1 || month > 12)
    throw new RangeError(`month must be 1..12 (1=Tagu), got ${month}`)
  if (!Number.isInteger(weekdayJs) || weekdayJs < 0 || weekdayJs > 6)
    throw new RangeError(`weekdayJs must be 0..6 (0=Sunday), got ${weekdayJs}`)
  const g = month % 4
  return {
    yatYaza: YAT_YAZA_JS[g].includes(weekdayJs),
    // 'full' = whole day, 'afternoon' = Wednesday afternoon only.
    pyathada: PYATHADA_JS[g].includes(weekdayJs)
      ? 'full'
      : g === 0 && weekdayJs === 3
        ? 'afternoon'
        : null,
    monthGroup: g,
  }
}

export function nagaHead(month) {
  if (!Number.isInteger(month) || month < 1 || month > 12)
    throw new RangeError(`month must be 1..12 (1=Tagu), got ${month}`)
  return ['west', 'north', 'east', 'south'][Math.floor((month % 12) / 3)]
}

export const NAGA_LABEL = {
  west: { my: 'အနောက်', en: 'West', arrow: '←' },
  north: { my: 'မြောက်', en: 'North', arrow: '↑' },
  east: { my: 'အရှေ့', en: 'East', arrow: '→' },
  south: { my: 'တောင်', en: 'South', arrow: '↓' },
}

// Everything the calendar add-on needs for one Gregorian date
// (month 1–12), derived from the app's single conversion. Weekday
// is read in UTC, so a device timezone can never shift the day.
export function myanmarDayInfoFor(gy, gm, gd) {
  const md = myanmarDateFor(gy, gm, gd)
  const weekdayJs = new Date(Date.UTC(gy, gm - 1, gd)).getUTCDay()
  const month = astroMonth(md)
  return {
    md,
    sabbath: sabbathFlagsFor(myanmarAbsoluteDay(md), myanmarMonthLength(md)),
    astro: astrologicalDay(month, weekdayJs),
    naga: nagaHead(month),
  }
}
