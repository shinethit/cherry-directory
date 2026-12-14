import { describe, it, expect } from 'vitest'
import {
  marketTownIndex,
  marketTownName,
  marketTownPanelName,
  holidayNameFor,
  isPublicHoliday,
  EMBEDDED_HOLIDAYS,
} from './calendarOverlays'
import { myanmarDateFor, thingyanYearTurn } from './myanmarCalendar'

// v9.45 — market cycle + holiday data vectors. Same verified
// dataset as NgweSarYin v7.6.100 (printed 2027 calendar, Gazette
// 2027, official 2026 lists). NOTE: no filesystem-path comparisons.

describe('v9.45 market cycle — anchor and modulo', () => {
  it('anchor 2025-01-01 = ရွှေညောင်, then the 5-day rotation', () => {
    expect(marketTownName(2025, 1, 1, true)).toBe('ရွှေညောင်')
    expect(marketTownName(2025, 1, 2, true)).toBe('ညောင်ရွှေ')
    expect(marketTownName(2025, 1, 3, true)).toBe('ဟိုပုံး')
    expect(marketTownName(2025, 1, 4, true)).toBe('တောင်ကြီး')
    expect(marketTownName(2025, 1, 5, true)).toBe('တောင်နီ')
    expect(marketTownName(2025, 1, 6, true)).toBe('ရွှေညောင်')
    // Before the anchor the modulo still works (never pauses).
    expect(marketTownIndex(2024, 12, 31)).toBe(4)
    expect(marketTownName(2024, 12, 27, true)).toBe('ရွှေညောင်')
  })

  it('printed 2027 calendar samples', () => {
    expect(marketTownName(2027, 1, 1, true)).toBe('ရွှေညောင်')
    expect(marketTownName(2027, 1, 4, true)).toBe('တောင်ကြီး')
    expect(marketTownName(2027, 4, 1, true)).toBe('ရွှေညောင်')
    expect(marketTownName(2027, 4, 13, true)).toBe('ဟိုပုံး')
    expect(marketTownName(2027, 4, 14, true)).toBe('တောင်ကြီး')
    expect(marketTownName(2027, 10, 1, true)).toBe('တောင်ကြီး')
    expect(marketTownName(2027, 10, 15, true)).toBe('ဟိုပုံး')
    expect(marketTownName(2027, 12, 1, true)).toBe('တောင်နီ')
    expect(marketTownName(2027, 12, 24, true)).toBe('ဟိုပုံး')
    expect(marketTownName(2027, 12, 25, true)).toBe('တောင်ကြီး')
    expect(marketTownName(2027, 12, 26, true)).toBe('တောင်နီ')
    expect(marketTownName(2027, 4, 14, false)).toBe('Taunggyi')
    expect(marketTownName(2027, 4, 1, false)).toBe('Shwe Nyaung')
  })

  it('fifth town: cell တောင်နီ, panel တောင်နီ/မိုင်းသောက်', () => {
    expect(marketTownName(2027, 12, 1, true)).toBe('တောင်နီ')
    expect(marketTownPanelName(2027, 12, 1, true)).toBe('တောင်နီ/မိုင်းသောက်')
    expect(marketTownPanelName(2027, 12, 1, false)).toBe('Taung Ni / Mine Thauk')
    expect(marketTownPanelName(2027, 4, 14, true)).toBe('တောင်ကြီး')
  })
})

describe('v9.45 holidays — embedded official tables', () => {
  it('2026 and 2027 each carry exactly 32 dated days', () => {
    expect(Object.keys(EMBEDDED_HOLIDAYS[2026]).length).toBe(32)
    expect(Object.keys(EMBEDDED_HOLIDAYS[2027]).length).toBe(32)
  })

  it('2027 Gazette dates and names', () => {
    const h = (m, d) => holidayNameFor(2027, m, d, true)
    expect(h(1, 1)).toBe('နိုင်ငံတကာနှစ်သစ်ကူးနေ့')
    expect(h(1, 4)).toBe('လွတ်လပ်ရေးနေ့')
    expect(h(1, 8)).toBe('ကရင်နှစ်သစ်ကူးနေ့')
    expect(h(2, 7)).toBe('တရုတ်နှစ်သစ်ကူးနေ့')
    expect(h(2, 12)).toBe('ပြည်ထောင်စုနေ့')
    expect(h(3, 1)).toBe('တောင်သူလယ်သမားနေ့ (အပိုပိတ်ရက်)')
    expect(h(3, 2)).toBe('တောင်သူလယ်သမားနေ့')
    expect(h(3, 22)).toBe('တပေါင်းလပြည့်နေ့')
    expect(h(3, 27)).toBe('တပ်မတော်နေ့')
    for (let d = 10; d <= 18; d++) expect(isPublicHoliday(2027, 4, d)).toBe(true)
    expect(h(4, 13)).toBe('သင်္ကြန်အကြိုနေ့')
    expect(h(4, 14)).toBe('သင်္ကြန်အကျနေ့')
    expect(holidayNameFor(2027, 4, 14, false)).toBe('Thingyan Day')
    expect(h(4, 17)).toBe('နှစ်ဆန်းတစ်ရက်နေ့')
    expect(h(5, 1)).toBe('အလုပ်သမားနေ့')
    expect(h(5, 20)).toBe('ကဆုန်လပြည့်နေ့')
    expect(h(5, 21)).toBe('ကဆုန်လပြည့်နေ့ (အပိုပိတ်ရက်)')
    expect(h(7, 18)).toBe('ဝါဆိုလပြည့်နေ့')
    expect(h(7, 19)).toBe('အာဇာနည်နေ့')
    expect(h(10, 14)).toBe('သီတင်းကျွတ်လပြည့်နေ့ (အပိုပိတ်ရက်)')
    expect(h(10, 15)).toBe('သီတင်းကျွတ်လပြည့်နေ့')
    expect(h(10, 16)).toBe('သီတင်းကျွတ်လပြည့်နေ့ (အပိုပိတ်ရက်)')
    expect(h(11, 13)).toBe('တန်ဆောင်မုန်းလပြည့်နေ့')
    expect(h(11, 22)).toBe('အမျိုးသားအောင်ပွဲနေ့ (အပိုပိတ်ရက်)')
    expect(h(11, 23)).toBe('အမျိုးသားအောင်ပွဲနေ့')
    expect(h(12, 25)).toBe('ခရစ္စမတ်နေ့')
    expect(h(12, 27)).toBe('ကရင်နှစ်သစ်ကူးနေ့ (အပိုပိတ်ရက်)')
    expect(h(12, 28)).toBe('ကရင်နှစ်သစ်ကူးနေ့')
    // Eid al-Adha + Deepavali 2027 are TBD in the Gazette — absent,
    // never forecast. No other 2027 day is a holiday.
    expect(h(5, 16)).toBeNull()
    expect(h(5, 17)).toBeNull()
    expect(h(4, 9)).toBeNull()
    expect(h(4, 19)).toBeNull()
    expect(h(12, 31)).toBeNull()
  })

  it('2026 official dates and names', () => {
    const h = (m, d) => holidayNameFor(2026, m, d, true)
    expect(h(1, 1)).toBe('နိုင်ငံတကာနှစ်သစ်ကူးနေ့')
    expect(h(1, 2)).toBe('နိုင်ငံတကာနှစ်သစ်ကူးနေ့ (အပိုပိတ်ရက်)')
    expect(h(1, 4)).toBe('လွတ်လပ်ရေးနေ့')
    expect(h(2, 12)).toBe('ပြည်ထောင်စုနေ့')
    expect(h(2, 13)).toBe('ပြည်ထောင်စုနေ့ (အပိုပိတ်ရက်)')
    expect(h(2, 16)).toBe('တရုတ်နှစ်သစ်ကူးနေ့ (အပိုပိတ်ရက်)')
    expect(h(2, 17)).toBe('တရုတ်နှစ်သစ်ကူးနေ့')
    expect(h(3, 2)).toContain('တောင်သူလယ်သမားနေ့')
    expect(h(3, 27)).toBe('တပ်မတော်နေ့')
    expect(h(4, 3)).toBe('သောကြာနေ့ကြီး')
    for (let d = 11; d <= 19; d++) expect(isPublicHoliday(2026, 4, d)).toBe(true)
    expect(h(4, 13)).toBe('သင်္ကြန်အကြိုနေ့')
    expect(h(4, 17)).toBe('နှစ်ဆန်းတစ်ရက်နေ့')
    expect(h(4, 30)).toBe('ကဆုန်လပြည့်နေ့')
    expect(h(5, 1)).toBe('အလုပ်သမားနေ့')
    expect(h(5, 28)).toBe('ကုရ်ဘာနီအစ်နေ့')
    expect(holidayNameFor(2026, 5, 28, false)).toBe('Eid al-Adha')
    expect(h(5, 27)).toBeNull() // forecast-site date, rejected
    expect(h(7, 19)).toBe('အာဇာနည်နေ့')
    expect(h(7, 29)).toBe('ဝါဆိုလပြည့်နေ့')
    expect(h(10, 25)).toBe('သီတင်းကျွတ်လပြည့်နေ့ (အပိုပိတ်ရက်)')
    expect(h(10, 26)).toBe('သီတင်းကျွတ်လပြည့်နေ့')
    expect(h(10, 27)).toBe('သီတင်းကျွတ်လပြည့်နေ့ (အပိုပိတ်ရက်)')
    expect(h(11, 8)).toBe('ဒီပါဝလီနေ့')
    expect(h(11, 10)).toBeNull() // earlier conflict date, resolved to Nov 8
    expect(h(11, 23)).toBe('တန်ဆောင်မုန်းလပြည့်နေ့ (အပိုပိတ်ရက်)')
    expect(h(11, 24)).toBe('တန်ဆောင်မုန်းလပြည့်နေ့')
    expect(h(12, 4)).toBe('အမျိုးသားနေ့')
    expect(h(12, 25)).toBe('ခရစ္စမတ်နေ့')
    // No Kayin New Year falls in 2026.
    expect(h(1, 8)).toBeNull()
  })
})

describe('v9.45 holidays — derived certain rules outside embedded years', () => {
  it('fixed Gregorian dates derive in 2028', () => {
    expect(holidayNameFor(2028, 1, 1, true)).toBe('နိုင်ငံတကာနှစ်သစ်ကူးနေ့')
    expect(holidayNameFor(2028, 1, 4, true)).toBe('လွတ်လပ်ရေးနေ့')
    expect(holidayNameFor(2028, 2, 12, true)).toBe('ပြည်ထောင်စုနေ့')
    expect(holidayNameFor(2028, 3, 2, true)).toContain('တောင်သူလယ်သမားနေ့')
    expect(holidayNameFor(2028, 3, 27, true)).toBe('တပ်မတော်နေ့')
    expect(holidayNameFor(2028, 5, 1, true)).toBe('အလုပ်သမားနေ့')
    expect(holidayNameFor(2028, 7, 19, true)).toBe('အာဇာနည်နေ့')
    expect(holidayNameFor(2028, 12, 25, true)).toBe('ခရစ္စမတ်နေ့')
  })

  it('full-moon holidays derive from the Myanmar engine (2028)', () => {
    // Find each full-moon month's full day in 2028 and check the name.
    const expected = {
      12: 'တပေါင်းလပြည့်နေ့', 2: 'ကဆုန်လပြည့်နေ့', 4: 'ဝါဆိုလပြည့်နေ့',
      7: 'သီတင်းကျွတ်လပြည့်နေ့', 8: 'တန်ဆောင်မုန်းလပြည့်နေ့',
    }
    const seen = new Set()
    for (let m = 1; m <= 12; m++) {
      const dim = new Date(2028, m, 0).getDate()
      for (let d = 1; d <= dim; d++) {
        const md = myanmarDateFor(2028, m, d)
        if (md.phase === 'full' && expected[md.monthIndex]) {
          expect(holidayNameFor(2028, m, d, true)).toContain(expected[md.monthIndex])
          seen.add(md.monthIndex)
        }
      }
    }
    expect(seen.size).toBe(5)
  })

  it('Thingyan core derives around the computed year turn (2028)', () => {
    const turn = Number(thingyanYearTurn(2028).slice(8, 10))
    expect(holidayNameFor(2028, 4, turn - 4, true)).toBe('သင်္ကြန်အကြိုနေ့')
    expect(holidayNameFor(2028, 4, turn - 3, true)).toBe('သင်္ကြန်အကျနေ့')
    expect(holidayNameFor(2028, 4, turn - 2, true)).toBe('သင်္ကြန်အကြတ်နေ့')
    expect(holidayNameFor(2028, 4, turn - 1, true)).toBe('သင်္ကြန်အတက်နေ့')
    expect(holidayNameFor(2028, 4, turn, true)).toBe('နှစ်ဆန်းတစ်ရက်နေ့')
    // Bridge days around Thingyan are NOT derived.
    expect(holidayNameFor(2028, 4, turn - 5, true)).toBeNull()
    expect(holidayNameFor(2028, 4, turn + 1, true)).toBeNull()
  })

  it('National Day = Tazaungmone waning 10; Kayin = Pyatho waxing 1', () => {
    // Embedded-year cross-checks of the rule itself.
    const nd26 = myanmarDateFor(2026, 12, 4)
    expect([nd26.monthIndex, nd26.phase, nd26.day]).toEqual([8, 'waning', 10])
    const nd27 = myanmarDateFor(2027, 11, 23)
    expect([nd27.monthIndex, nd27.phase, nd27.day]).toEqual([8, 'waning', 10])
    const kayin27 = myanmarDateFor(2027, 1, 8)
    expect([kayin27.monthIndex, kayin27.phase, kayin27.day]).toEqual([10, 'waxing', 1])
    const kayin27b = myanmarDateFor(2027, 12, 28)
    expect([kayin27b.monthIndex, kayin27b.phase, kayin27b.day]).toEqual([10, 'waxing', 1])
    // Derived in 2028 wherever those lunar days fall.
    let nd = 0
    let kayin = 0
    for (let m = 1; m <= 12; m++) {
      const dim = new Date(2028, m, 0).getDate()
      for (let d = 1; d <= dim; d++) {
        const md = myanmarDateFor(2028, m, d)
        if (md.monthIndex === 8 && md.phase === 'waning' && md.day === 10) {
          expect(holidayNameFor(2028, m, d, true)).toContain('အမျိုးသားနေ့')
          nd++
        }
        if (md.monthIndex === 10 && md.phase === 'waxing' && md.day === 1) {
          expect(holidayNameFor(2028, m, d, true)).toContain('ကရင်နှစ်သစ်ကူးနေ့')
          kayin++
        }
      }
    }
    expect(nd).toBe(1)
    expect(kayin).toBeGreaterThanOrEqual(1)
  })

  it('announced/bridge days never derive outside embedded years', () => {
    // Chinese New Year, Eid, Deepavali, Good Friday, bridge extras:
    // 2028 must not invent them. (Fixed/derived dates excluded here.)
    expect(holidayNameFor(2028, 1, 2, true)).toBeNull()
    expect(holidayNameFor(2028, 2, 13, true)).toBeNull()
    expect(holidayNameFor(2028, 3, 1, true)).toBeNull()
    expect(holidayNameFor(2028, 12, 31, true)).toBeNull()
    // 2025 (past, not embedded) still derives the certain core.
    expect(holidayNameFor(2025, 1, 4, true)).toBe('လွတ်လပ်ရေးနေ့')
    expect(holidayNameFor(2025, 4, 17, true)).toBe('နှစ်ဆန်းတစ်ရက်နေ့')
  })
})
