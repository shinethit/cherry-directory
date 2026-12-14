// v9.45: Myanmar calendar conversion for the calendar overlays.
// Implements the published Myanmar calendar algorithm by
// Dr Yan Naing Aye ("Algorithm, Program and Calculation of Myanmar
// Calendar", reference implementation https://github.com/yan9a/mmcal,
// MIT License, (c) 2018 Yan Naing Aye). Same verified dataset as
// NgweSarYin v7.6.100 — one source, no divergent copy. No new
// dependency: the core conversion is small and unit-tested against
// the printed 2027 calendar (full/new moons, Thingyan year turns,
// watat years). Naming follows the algorithm: the late-month prefix
// is နှောင်း only (no ဦး prefix after the year turn).
// Distinct from src/lib/myanmarDate.js (Gregorian formatting in
// Myanmar language); digit conversion is reused from there.

import { toMyanmarDigits } from './myanmarDate'

const SY = 1577917828 / 4320000 // solar year
const LM = 1577917828 / 53433336 // lunar month
const MO = 1954168.050623 // beginning of 0 ME

// Month index: 0 first Waso, 1 Tagu … 12 Tabaung.
const MONTHS_MY = [
  'ပဝါဆို', 'တန်ခူး', 'ကဆုန်', 'နယုန်', 'ဝါဆို', 'ဝါခေါင်',
  'တော်သလင်း', 'သီတင်းကျွတ်', 'တန်ဆောင်မုန်း', 'နတ်တော်',
  'ပြာသို', 'တပို့တွဲ', 'တပေါင်း',
]
const MONTHS_EN = [
  'First Waso', 'Tagu', 'Kason', 'Nayon', 'Waso', 'Wagaung',
  'Tawthalin', 'Thadingyut', 'Tazaungmone', 'Nadaw',
  'Pyatho', 'Tabodwe', 'Tabaung',
]
const PHASES = ['waxing', 'full', 'waning', 'new']
const PHASE_MY = {
  waxing: 'လဆန်း',
  full: 'လပြည့်',
  waning: 'လဆုတ်',
  new: 'လကွယ်',
}
const PHASE_EN = {
  waxing: 'waxing',
  full: 'full moon',
  waning: 'waning',
  new: 'new moon',
}

function gregorianToJdn(gy, gm, gd) {
  const a = Math.floor((14 - gm) / 12)
  const y = gy + 4800 - a
  const m = gm + 12 * a - 3
  return (
    gd +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  )
}

function checkWatat(my) {
  let ed = (SY * (my + 3739)) % LM
  const NM = 8
  const TA = (SY / 12 - LM) * (12 - NM)
  if (ed < TA) ed += LM
  const TW = LM - (SY / 12 - LM) * NM
  let watat = ed >= TW ? 1 : 0
  let WO = -4 / NM
  if (my === 1377) WO += 1
  if (my === 1344) watat = 1
  else if (my === 1345) watat = 0
  const fm = Math.round(SY * my + MO - ed + 4.5 * LM + WO)
  return { watat, fm }
}

function checkMyanmarYear(my) {
  let yd = 0
  const { watat: w2, fm: fm2 } = checkWatat(my)
  let w1 = 0
  let fm1 = 0
  for (;;) {
    yd += 1
    const prev = checkWatat(my - yd)
    w1 = prev.watat
    fm1 = prev.fm
    if (w1) break
  }
  let bw = 0
  let myt = w2
  if (w2) {
    const nd = (((fm2 - fm1) % 354) + 354) % 354
    bw = Math.floor(nd / 31)
    myt = bw + 1
  }
  const tg1 = fm1 + 354 * yd - 102
  return { myt, watat: w2, bw, tg1 }
}

function jdnToMyanmar(jdn) {
  const my = Math.floor((jdn - 0.5 - MO) / SY)
  const { myt, watat, bw, tg1 } = checkMyanmarYear(my)
  let dd = jdn - tg1 + 1
  const myl = 354 + watat * 30 + bw
  const mmt = Math.floor((dd - 1) / myl)
  dd -= mmt * myl
  const t = Math.floor(myl / (dd + 266))
  const s = 29.5 + (t * bw) / 5
  const c = 117 + (t * bw * 14) / 5
  dd += t * 266 - (1 - t) * (myl - 266)
  let mm = Math.floor((dd + c) / s)
  const md = dd - Math.floor(s * mm - c - 0.1)
  mm = ((mm % 16) + 16) % 16
  mm -= 12 * Math.floor(mm / 13)
  let mml = 30 - (mm % 2)
  if (mm === 3) mml += bw
  const ms = Math.floor((md + 1) / 16) + Math.floor(md / 16) + Math.floor(md / mml)
  const d = md - 15 * Math.floor(md / 16)
  return {
    year: my,
    monthIndex: mm,
    isLate: mmt !== 0,
    isSecondWaso: myt !== 0 && mm === 4,
    phase: PHASES[ms],
    day: d,
  }
}

// Convert a Gregorian date (month 1–12) to its Myanmar date:
// { year, monthIndex, isLate, isSecondWaso, phase, day } where
// phase is 'waxing' | 'full' | 'waning' | 'new' and day is the day
// within the phase (full/new carry day 15; the label uses the word).
export function myanmarDateFor(gy, gm, gd) {
  return jdnToMyanmar(gregorianToJdn(gy, gm, gd))
}

// 'regular' | 'little-watat' | 'big-watat' for a Myanmar era year.
export function myanmarYearType(my) {
  const { myt } = checkMyanmarYear(my)
  return myt === 2 ? 'big-watat' : myt === 1 ? 'little-watat' : 'regular'
}

// The Gregorian date (ISO) on which the Myanmar year increments in
// the given Gregorian year — နှစ်ဆန်းတစ်ရက်နေ့ (Myanmar New Year's
// Day), found by scanning April for the year change.
export function thingyanYearTurn(gregorianYear) {
  for (let d = 10; d <= 20; d++) {
    const cur = myanmarDateFor(gregorianYear, 4, d)
    const prev = myanmarDateFor(gregorianYear, 4, d - 1)
    if (cur.year === prev.year + 1) {
      return `${gregorianYear}-04-${String(d).padStart(2, '0')}`
    }
  }
  throw new Error(`thingyanYearTurn: no year turn found in April ${gregorianYear}`)
}

export function myanmarMonthName(md, isMy) {
  if (isMy) {
    return `${md.isLate ? 'နှောင်း' : ''}${md.isSecondWaso ? 'ဒု' : ''}${MONTHS_MY[md.monthIndex]}`
  }
  const base = md.isSecondWaso ? 'Second Waso' : MONTHS_EN[md.monthIndex]
  return `${md.isLate ? 'Late ' : ''}${base}`
}

export function myanmarPhaseName(phase, isMy) {
  return isMy ? PHASE_MY[phase] : PHASE_EN[phase]
}

// Full Myanmar date label, e.g. MY "၁၃၈၈ နှောင်းတန်ခူး လဆန်း ၇ ရက်",
// EN "1388 Late Tagu waxing 7". Full/new moon days carry the phase
// word instead of a day number.
export function formatMyanmarLunarDate(md, isMy) {
  const month = myanmarMonthName(md, isMy)
  if (isMy) {
    const year = toMyanmarDigits(md.year)
    if (md.phase === 'full' || md.phase === 'new') {
      return `${year} ${month} ${PHASE_MY[md.phase]}`
    }
    return `${year} ${month} ${PHASE_MY[md.phase]} ${toMyanmarDigits(md.day)} ရက်`
  }
  if (md.phase === 'full' || md.phase === 'new') {
    return `${md.year} ${month} ${PHASE_EN[md.phase]}`
  }
  return `${md.year} ${month} ${PHASE_EN[md.phase]} ${md.day}`
}

// Short label without the year, e.g. MY "နှောင်းတန်ခူး လဆန်း ၇",
// EN "Late Tagu waxing 7" (week rows).
export function formatMyanmarLunarShort(md, isMy) {
  const month = myanmarMonthName(md, isMy)
  if (md.phase === 'full' || md.phase === 'new') {
    return `${month} ${myanmarPhaseName(md.phase, isMy)}`
  }
  return isMy
    ? `${month} ${PHASE_MY[md.phase]} ${toMyanmarDigits(md.day)}`
    : `${month} ${PHASE_EN[md.phase]} ${md.day}`
}

// Header subtitle for a viewed Gregorian month (month0 = 0–11):
// the Myanmar year(s) and month(s) the month spans, e.g. April 2027
// straddles Thingyan, so BOTH years show:
// MY "မြန်မာ ၁၃၈၈–၈၉ · တပေါင်း / နှောင်းတန်ခူး / တန်ခူး",
// EN "Myanmar 1388–89 · Tabaung / Late Tagu / Tagu".
export function myanmarMonthSubtitle(gregorianYear, month0, isMy) {
  const daysInMonth = new Date(gregorianYear, month0 + 1, 0).getDate()
  const years = []
  const months = []
  for (let d = 1; d <= daysInMonth; d++) {
    const md = myanmarDateFor(gregorianYear, month0 + 1, d)
    if (!years.includes(md.year)) years.push(md.year)
    const name = myanmarMonthName(md, isMy)
    if (!months.includes(name)) months.push(name)
  }
  const yearLabel =
    years.length === 1
      ? isMy
        ? toMyanmarDigits(years[0])
        : String(years[0])
      : isMy
        ? `${toMyanmarDigits(years[0])}–${toMyanmarDigits(String(years[years.length - 1] % 100).padStart(2, '0'))}`
        : `${years[0]}–${String(years[years.length - 1] % 100).padStart(2, '0')}`
  return `${isMy ? 'မြန်မာ' : 'Myanmar'} ${yearLabel} · ${months.join(' / ')}`
}
