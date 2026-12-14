import { describe, it, expect } from 'vitest'
import {
  myanmarDateFor,
  myanmarYearType,
  thingyanYearTurn,
  formatMyanmarLunarDate,
  myanmarMonthSubtitle,
} from './myanmarCalendar'

// v9.45 — Myanmar calendar algorithm vectors. Same verified dataset
// as NgweSarYin v7.6.100: 2027 full/new moons from the printed 2027
// calendar (25/25), 2026 full moons from the official holiday list,
// Thingyan year turns, watat years, day samples from printed small
// numerals. NOTE: no filesystem-path comparisons in this file.

function phaseDates(year, phase) {
  const out = []
  for (let m = 1; m <= 12; m++) {
    const dim = new Date(year, m, 0).getDate()
    for (let d = 1; d <= dim; d++) {
      if (myanmarDateFor(year, m, d).phase === phase) {
        out.push(`${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
      }
    }
  }
  return out
}

describe('v9.45 myanmarCalendar — full/new moons', () => {
  it('2027 full and new moons match the printed calendar exactly (25 dates)', () => {
    const moons = [...phaseDates(2027, 'full'), ...phaseDates(2027, 'new')].sort()
    expect(moons).toEqual([
      '2027-01-07', '2027-01-22', '2027-02-06', '2027-02-21',
      '2027-03-07', '2027-03-22', '2027-04-06', '2027-04-21',
      '2027-05-05', '2027-05-20', '2027-06-04', '2027-06-19',
      '2027-07-03', '2027-07-18', '2027-08-02', '2027-08-17',
      '2027-08-31', '2027-09-15', '2027-09-30', '2027-10-15',
      '2027-10-29', '2027-11-13', '2027-11-28', '2027-12-13',
      '2027-12-27',
    ])
    // Phase split: Jan 7 new, Jan 22 full (ပြာသိုလပြည့်), alternating.
    expect(myanmarDateFor(2027, 1, 7).phase).toBe('new')
    expect(myanmarDateFor(2027, 1, 22).phase).toBe('full')
    expect(myanmarDateFor(2027, 4, 21).phase).toBe('full')
    expect(myanmarDateFor(2027, 12, 27).phase).toBe('new')
  })

  it('2026 full moons match the official holiday dates', () => {
    const fulls = phaseDates(2026, 'full')
    for (const iso of ['2026-03-02', '2026-04-30', '2026-07-29', '2026-10-26', '2026-11-24']) {
      expect(fulls).toContain(iso)
    }
    // တပေါင်း / ကဆုန် / ဒုဝါဆို (big watat 1388) / သီတင်းကျွတ် / တန်ဆောင်မုန်း
    expect(myanmarDateFor(2026, 3, 2).monthIndex).toBe(12)
    expect(myanmarDateFor(2026, 4, 30).monthIndex).toBe(2)
    const waso = myanmarDateFor(2026, 7, 29)
    expect(waso.monthIndex).toBe(4)
    expect(waso.isSecondWaso).toBe(true)
    expect(myanmarDateFor(2026, 10, 26).monthIndex).toBe(7)
    expect(myanmarDateFor(2026, 11, 24).monthIndex).toBe(8)
  })

  it('2026 new moons: 12 or 13, each followed by waxing 1', () => {
    const news = phaseDates(2026, 'new')
    expect(news.length).toBeGreaterThanOrEqual(12)
    expect(news.length).toBeLessThanOrEqual(13)
    for (const iso of news) {
      const [y, m, d] = iso.split('-').map(Number)
      const next = new Date(y, m - 1, d + 1)
      const nd = myanmarDateFor(next.getFullYear(), next.getMonth() + 1, next.getDate())
      expect(nd.phase).toBe('waxing')
      expect(nd.day).toBe(1)
    }
  })
})

describe('v9.45 myanmarCalendar — Thingyan turns and watat years', () => {
  it('Myanmar year increments on Apr 17 in 2025–2028', () => {
    for (const y of [2025, 2026, 2027, 2028]) {
      expect(thingyanYearTurn(y)).toBe(`${y}-04-17`)
      expect(myanmarDateFor(y, 4, 17).year).toBe(myanmarDateFor(y, 4, 16).year + 1)
    }
  })

  it('watat years 1382–1397 match the verified table', () => {
    const expected = {
      1382: 'little-watat', 1385: 'big-watat', 1388: 'big-watat',
      1391: 'little-watat', 1393: 'big-watat', 1396: 'little-watat',
    }
    for (let y = 1382; y <= 1397; y++) {
      expect(myanmarYearType(y)).toBe(expected[y] || 'regular')
    }
  })
})

describe('v9.45 myanmarCalendar — day samples and labels', () => {
  it('printed-calendar day samples', () => {
    // 2027-01-01 နတ်တော် လဆုတ် ၈
    expect(formatMyanmarLunarDate(myanmarDateFor(2027, 1, 1), true)).toBe('၁၃၈၈ နတ်တော် လဆုတ် ၈ ရက်')
    // 2027-01-08 ပြာသို လဆန်း ၁
    expect(formatMyanmarLunarDate(myanmarDateFor(2027, 1, 8), true)).toBe('၁၃၈၈ ပြာသို လဆန်း ၁ ရက်')
    // 2027-04-01 တပေါင်း လဆုတ် ၁၀
    expect(formatMyanmarLunarDate(myanmarDateFor(2027, 4, 1), true)).toBe('၁၃၈၈ တပေါင်း လဆုတ် ၁၀ ရက်')
    // 2027-04-06 လကွယ်, 04-07 နှောင်းတန်ခူး လဆန်း ၁, 04-13 လဆန်း ၇
    expect(formatMyanmarLunarDate(myanmarDateFor(2027, 4, 6), true)).toBe('၁၃၈၈ တပေါင်း လကွယ်')
    expect(formatMyanmarLunarDate(myanmarDateFor(2027, 4, 7), true)).toBe('၁၃၈၈ နှောင်းတန်ခူး လဆန်း ၁ ရက်')
    expect(formatMyanmarLunarDate(myanmarDateFor(2027, 4, 13), true)).toBe('၁၃၈၈ နှောင်းတန်ခူး လဆန်း ၇ ရက်')
    // 2027-04-21 တန်ခူး လပြည့် (algorithm naming, no ဦး prefix)
    expect(formatMyanmarLunarDate(myanmarDateFor(2027, 4, 21), true)).toBe('၁၃၈၉ တန်ခူး လပြည့်')
    expect(formatMyanmarLunarDate(myanmarDateFor(2027, 4, 13), false)).toBe('1388 Late Tagu waxing 7')
    // 2027-10-01 သီတင်းကျွတ် လဆန်း ၁; 2027-12-01 နတ်တော် လဆန်း ၃
    expect(formatMyanmarLunarDate(myanmarDateFor(2027, 10, 1), true)).toBe('၁၃၈၉ သီတင်းကျွတ် လဆန်း ၁ ရက်')
    expect(formatMyanmarLunarDate(myanmarDateFor(2027, 12, 1), true)).toBe('၁၃၈၉ နတ်တော် လဆန်း ၃ ရက်')
  })

  it('month subtitle straddling Thingyan shows both years', () => {
    expect(myanmarMonthSubtitle(2027, 3, true)).toBe('မြန်မာ ၁၃၈၈–၈၉ · တပေါင်း / နှောင်းတန်ခူး / တန်ခူး')
    expect(myanmarMonthSubtitle(2027, 3, false)).toBe('Myanmar 1388–89 · Tabaung / Late Tagu / Tagu')
    expect(myanmarMonthSubtitle(2027, 0, true)).toContain('မြန်မာ ၁၃၈၈ ·')
  })
})
