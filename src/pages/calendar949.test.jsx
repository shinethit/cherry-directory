// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import CalendarPage from './CalendarPage'
import {
  astrologicalDay, myanmarDayInfoFor, myanmarAbsoluteDay,
  myanmarMonthLength, nagaHead, sabbathFlagsFor,
} from '../lib/myanmarAstro'
import {
  DEFAULT_CALENDAR_OVERLAYS, parseCalendarOverlays, marketTownName,
} from '../lib/calendarOverlays'

// v9.49 — ဥပုသ်/အဖိတ် (ON), ရက်ရာဇာ/ပြဿဒါး + နဂါးခေါင်း (OFF) tap
// chips over the app's ONE conversion (myanmarCalendar.js), same
// rule tables as NgweSarYin v7.7.43. UI time frozen at 2026-12-18.
//
// Windows rule: this file makes NO filesystem-path comparisons —
// node:path only locates files read with readFileSync. The one path
// predicate below is unit-tested with backslash paths directly.
const normalizeFsPath = (p) => p.split('\\').join('/')

const { LANG, STABLE_AUTH } = vi.hoisted(() => ({
  LANG: { current: 'mm' },
  STABLE_AUTH: { isLoggedIn: false, user: null, isModerator: false, isAdmin: false },
}))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => STABLE_AUTH }))
vi.mock('../contexts/LangContext', () => ({ useLang: () => ({ lang: LANG.current }) }))
vi.mock('../contexts/AppConfigContext', () => ({
  useAppConfig: () => ({ app_name: 'Cherry Directory', app_city: 'တောင်ကြီးမြို့' }),
}))
vi.mock('../lib/toast', () => ({ showError: vi.fn(), showSuccess: vi.fn() }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    from() {
      const b = {
        select: () => b, eq: () => b, order: () => b, limit: () => b,
        in: () => b, or: () => b, lt: () => b, gte: () => b,
        maybeSingle: () => b, single: () => b, upsert: () => b,
        delete: () => b, match: () => b,
        then(resolve) { resolve({ data: [], error: null }) },
      }
      return b
    },
  },
}))

const chips = () => [...document.querySelectorAll('[data-calendar-chip]')]
const chip = (k) => document.querySelector(`[data-calendar-chip="${k}"]`)
function renderCalendar() {
  return render(<MemoryRouter initialEntries={['/calendar']}><CalendarPage /></MemoryRouter>)
}
beforeEach(() => {
  cleanup(); vi.clearAllMocks(); LANG.current = 'mm'
  window.localStorage.removeItem('cd_cal_overlays')
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(new Date(2026, 11, 18, 12, 0, 0))
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('v9.49 rules — Sabbath, Yat Yaza/Pyathada, Naga', () => {
  it('windows backslash paths normalize', () => {
    expect(normalizeFsPath('D:\\repo\\src\\lib\\myanmarAstro.js').endsWith('lib/myanmarAstro.js')).toBe(true)
  })
  it('Sabbath/eve rules for 29- and 30-day months', () => {
    for (const d of [8, 15, 23, 29]) expect(sabbathFlagsFor(d, 29).isSabbath).toBe(true)
    for (const d of [7, 14, 22, 28]) expect(sabbathFlagsFor(d, 29).isSabbathEve).toBe(true)
    expect(sabbathFlagsFor(30, 30)).toEqual({ isSabbath: true, isSabbathEve: false })
    expect(sabbathFlagsFor(29, 30)).toEqual({ isSabbath: false, isSabbathEve: true })
    expect(sabbathFlagsFor(9, 30)).toEqual({ isSabbath: false, isSabbathEve: false })
  })
  it('known dates through the real conversion (NgweSarYin gate)', () => {
    const s = [], e = []
    for (let d = 1; d <= 31; d++) {
      const a = myanmarDayInfoFor(2026, 12, d)
      if (a.sabbath.isSabbath) s.push(d)
      if (a.sabbath.isSabbathEve) e.push(d)
    }
    expect(s).toEqual([2, 9, 17, 24])
    expect(e).toEqual([1, 8, 16, 23, 31])
    expect(myanmarDayInfoFor(2027, 5, 20).sabbath.isSabbath).toBe(true) // Kason full
    expect(myanmarDayInfoFor(2027, 5, 19).sabbath.isSabbathEve).toBe(true)
    expect(myanmarDayInfoFor(2026, 7, 29).sabbath.isSabbath).toBe(true) // 2nd Waso full
  })
  it('absolute day / month length edges (phase day is not absolute)', () => {
    // New moon carries phase day 15; absolute is the month length.
    const dec9 = myanmarDayInfoFor(2026, 12, 9).md
    expect(dec9.phase).toBe('new'); expect(dec9.day).toBe(15)
    expect(myanmarMonthLength(dec9)).toBe(30); expect(myanmarAbsoluteDay(dec9)).toBe(30)
    // Waning 8 = absolute 23.
    expect(myanmarAbsoluteDay(myanmarDayInfoFor(2026, 12, 2).md)).toBe(23)
    // Big-watat Nayon (1388) is 30 days: Jun 13 eve, Jun 14 new moon.
    const nayon = myanmarDayInfoFor(2026, 6, 14)
    expect(nayon.md.monthIndex).toBe(3); expect(myanmarMonthLength(nayon.md)).toBe(30)
    expect(nayon.sabbath.isSabbath).toBe(true)
    expect(myanmarDayInfoFor(2026, 6, 13).sabbath.isSabbathEve).toBe(true)
    // Regular-year Nayon stays 29.
    expect(myanmarMonthLength(myanmarDayInfoFor(2027, 6, 5).md)).toBe(29)
  })
  it('every Yat Yaza/Pyathada month group x weekday', () => {
    const expected = {
      1: [[3, 5], [4, 6], []], 5: [[3, 5], [4, 6], []], 9: [[3, 5], [4, 6], []],
      2: [[4, 6], [3, 5], []], 6: [[4, 6], [3, 5], []], 10: [[4, 6], [3, 5], []],
      3: [[2, 4], [0, 1], []], 7: [[2, 4], [0, 1], []], 11: [[2, 4], [0, 1], []],
      4: [[0, 3], [2], [3]], 8: [[0, 3], [2], [3]], 12: [[0, 3], [2], [3]],
    }
    for (let m = 1; m <= 12; m++) for (let w = 0; w <= 6; w++) {
      const a = astrologicalDay(m, w)
      expect(a.yatYaza, `m${m} w${w}`).toBe(expected[m][0].includes(w))
      expect(a.pyathada, `m${m} w${w}`).toBe(
        expected[m][1].includes(w) ? 'full' : expected[m][2].includes(w) ? 'afternoon' : null)
    }
    // Overlap kept: Waso Wednesday is Yat Yaza AND afternoon Pyathada.
    expect(myanmarDayInfoFor(2026, 7, 29).astro).toEqual({ yatYaza: true, pyathada: 'afternoon', monthGroup: 0 })
    // First Waso counts as Waso.
    expect(myanmarDayInfoFor(2026, 6, 17).md.monthIndex).toBe(0)
    expect(myanmarDayInfoFor(2026, 6, 17).astro.pyathada).toBe('afternoon')
    expect(() => astrologicalDay(13, 0)).toThrow(RangeError)
  })
  it('Naga head all 12 months; market anchor unchanged', () => {
    expect([12, 1, 2].map(nagaHead)).toEqual(['west', 'west', 'west'])
    expect([3, 4, 5].map(nagaHead)).toEqual(['north', 'north', 'north'])
    expect([6, 7, 8].map(nagaHead)).toEqual(['east', 'east', 'east'])
    expect([9, 10, 11].map(nagaHead)).toEqual(['south', 'south', 'south'])
    expect(myanmarDayInfoFor(2026, 12, 18).naga).toBe('south')
    expect(marketTownName(2025, 1, 1, true)).toBe('ရွှေညောင်')
  })
  it('defaults and old 3-key prefs survive', () => {
    expect(DEFAULT_CALENDAR_OVERLAYS).toEqual({
      market: true, myanmar: true, holidays: true, sabbath: true, yatYaza: false, naga: false })
    expect(parseCalendarOverlays('{"market":false,"myanmar":true,"holidays":false}')).toEqual({
      market: false, myanmar: true, holidays: false, sabbath: true, yatYaza: false, naga: false })
    expect(parseCalendarOverlays('{bad')).toEqual(DEFAULT_CALENDAR_OVERLAYS)
    expect(parseCalendarOverlays(null)).toEqual(DEFAULT_CALENDAR_OVERLAYS)
  })
})

describe('v9.49 UI — chips tapped themselves, markers, detail, ⓘ', () => {
  it('defaults: Sabbath markers Dec 2026, no belief markers, no switch', async () => {
    const { container } = renderCalendar()
    expect(chips().map(c => c.getAttribute('aria-pressed')))
      .toEqual(['true', 'true', 'true', 'true', 'false', 'false'])
    expect(screen.queryAllByRole('switch')).toEqual([])
    const sab = [...container.querySelectorAll('[data-calendar-sabbath]')].map(el => el.getAttribute('data-calendar-sabbath'))
    const eve = [...container.querySelectorAll('[data-calendar-sabbath-eve]')].map(el => el.getAttribute('data-calendar-sabbath-eve'))
    expect(sab).toEqual(['2026-12-02', '2026-12-09', '2026-12-17', '2026-12-24'])
    expect(eve).toEqual(['2026-12-01', '2026-12-08', '2026-12-16', '2026-12-23', '2026-12-31'])
    expect(container.querySelector('[data-calendar-yat-yaza]')).toBeNull()
    expect(container.querySelector('[data-calendar-naga]')).toBeNull()
    expect(container.innerHTML).not.toContain('overflow-x-auto')
  }, 20000)

  it('tapping belief chips on: markers, Dec 9 detail overlap, ⓘ note, persisted', async () => {
    const { container } = renderCalendar()
    fireEvent.click(chip('yatYaza'))
    fireEvent.click(chip('naga'))
    expect(chip('yatYaza').getAttribute('aria-pressed')).toBe('true')
    expect(JSON.parse(window.localStorage.getItem('cd_cal_overlays')))
      .toEqual({ market: true, myanmar: true, holidays: true, sabbath: true, yatYaza: true, naga: true })
    // Dec 9 (Tazaungmone Wednesday): Yat Yaza + afternoon Pyathada + Naga arrow.
    expect(container.querySelector('[data-calendar-yat-yaza="2026-12-09"]')).toBeTruthy()
    expect(container.querySelector('[data-calendar-pyathada="2026-12-09"]').getAttribute('data-pyathada-kind')).toBe('afternoon')
    expect(container.querySelector('[data-calendar-pyathada="2026-12-24"]').getAttribute('data-pyathada-kind')).toBe('full')
    expect(container.querySelector('[data-calendar-naga="2026-12-18"]').textContent).toBe('↓')
    fireEvent.click(screen.getByLabelText(/9 .*ဥပုသ်နေ့/))
    await waitFor(() => expect(container.querySelector('[data-calendar-detail-sabbath]')).toBeTruthy())
    expect(container.querySelector('[data-calendar-detail-sabbath]').textContent).toContain('ဥပုသ်နေ့')
    expect(container.querySelector('[data-calendar-detail-astro]').textContent).toContain('ရက်ရာဇာ · မွန်းလွဲ ပြဿဒါး')
    expect(container.querySelector('[data-calendar-detail-naga]').textContent).toContain('→ အရှေ့')
    // ⓘ traditional-belief note opens on tap.
    fireEvent.click(container.querySelector('[data-calendar-astro-note] button'))
    await waitFor(() => expect(screen.getByText(/ရိုးရာအယူအဆအဖြစ် စိတ်ဝင်စားဖွယ်ရာသာ/)).toBeTruthy())
  }, 20000)

  it('week view and EN carry the add-on facts', async () => {
    window.localStorage.setItem('cd_cal_overlays', JSON.stringify({
      market: true, myanmar: true, holidays: true, sabbath: true, yatYaza: true, naga: true }))
    renderCalendar()
    fireEvent.click(screen.getByText('ပတ်'))
    await waitFor(() => expect(screen.getAllByText(/နဂါးခေါင်း/).length).toBeGreaterThanOrEqual(1))
    cleanup()
    LANG.current = 'en'
    const { container } = renderCalendar()
    expect(screen.getByText('Yat Yaza/Pyathada')).toBeTruthy()
    expect(screen.getByText('Naga head')).toBeTruthy()
    // Dec 18 selected: Yat Yaza, Naga South.
    expect(container.querySelector('[data-calendar-detail-astro]').textContent).toContain('Yat Yaza/Pyathada — Yat Yaza')
    expect(container.querySelector('[data-calendar-detail-naga]').textContent).toContain('↓ South')
  }, 20000)
})

// v9.49 (F) CHANGELOG — current-version pins (roll-forward pattern).
const CHANGES_MY_949 = [
  "ပြက္ခဒိန်မှာ ဥပုသ်နေ့နှင့် အဖိတ်နေ့ ပြပြီ — လဆန်း ၈၊ လပြည့်၊ လဆုတ် ၈၊ လကွယ်နှင့် ဥပုသ်မတိုင်မီ အဖိတ်နေ့တို့ ပါဝင်ပြီး အစမှာ ဖွင့်ထားသည်",
  "ရက်ရာဇာ/ပြဿဒါး ခလုတ် ထပ်ထည့်ထားသည် — လိုရင် နှိပ်ဖွင့်နိုင်ပြီး ဗုဒ္ဓဟူး မွန်းလွဲ ပြဿဒါးကိုလည်း သီးသန့် ခွဲပြသည်",
  "နဂါးခေါင်း အရပ် ခလုတ် ထပ်ထည့်ထားသည် — မြန်မာလအလိုက် အရပ်ကို မြှားဖြင့် ပြသည်",
  "ရက်တစ်ရက် နှိပ်လိုက်ရင် ဥပုသ်၊ ရက်ရာဇာ/ပြဿဒါးနှင့် နဂါးခေါင်း အသေးစိတ် ပေါ်မည် — ရိုးရာအယူအဆ မှတ်ချက်ကို ⓘ နှိပ်ဖတ်နိုင်သည်",
  "ပြက္ခဒိန် ခလုတ် ခြောက်ခုကို ဖုန်းမှာ ဘေးတိုက်ဆွဲစရာ မလိုဘဲ ခလုတ်ကိုယ်တိုင် နှိပ်ရသော ပုံစံဖြင့် သပ်သပ်ရပ်ရပ် စီထားသည်",
  "အရင် ရွေးထားသော ဈေးနေ့၊ မြန်မာပြက္ခဒိန်နှင့် ရုံးပိတ်ရက် အနေအထား မပျက်ပါ — အသစ်ထည့်သော ရိုးရာခလုတ် နှစ်ခုသာ အစမှာ ပိတ်ထားသည်",
]
const CHANGES_EN_949 = [
  "Sabbath days and their eves now show on the calendar — waxing 8, full moon, waning 8, new moon and the eve before each, on by default",
  "New Yat Yaza/Pyathada button — tap to show them, with the Wednesday-afternoon Pyathada marked separately",
  "New Naga head button — the direction for the Myanmar month, shown with an arrow",
  "Tap any day for its Sabbath, Yat Yaza/Pyathada and Naga head details — the traditional-belief note is under ⓘ",
  "All six calendar buttons sit neatly on a phone with no sideways scrolling — tap the button itself",
  "Your saved market day, Myanmar calendar and holiday choices are kept — only the two new traditional buttons start off",
]

describe('v9.49 (F) CHANGELOG — 9.49 entry, Header match, zero Admin', () => {
  it('(F) version-changes.json 9.49 matches Header.jsx, bullets, fallback', () => {
    const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
    const read = (rel) => readFileSync(join(rootDir, rel), 'utf8').replace(/\r\n/g, '\n')
    const changes = JSON.parse(read('version-changes.json'))
    expect(changes['9.49'].changesMy).toEqual(CHANGES_MY_949)
    expect(changes['9.49'].changesEn).toEqual(CHANGES_EN_949)
    expect(JSON.parse(read('package.json')).version).toBe('9.49')
    const header = read(join('src', 'components', 'Header.jsx'))
    expect(header).toContain("{ v: '9.49', date: '2026-12-18'")
    for (const item of CHANGES_MY_949) expect(header).toContain(item)
    const entry = header.slice(header.indexOf("{ v: '9.49'"), header.indexOf("{ v: '9.48'"))
    expect(entry).not.toMatch(/Admin/i)
    expect(JSON.stringify(changes['9.49'])).not.toMatch(/Admin/i)
    const lead = header.slice(header.indexOf('v{APP_VERSION}'), header.indexOf("{ v: '9.49'"))
    expect(lead).toContain('2026-12-18')
    const fallback = header.slice(header.indexOf('LEAD_FALLBACK_MY_949 = ['),
      header.indexOf('LEAD_FALLBACK_MY_949 = [') + 4000)
    for (const item of CHANGES_MY_949) expect(fallback).toContain(item)
    const history = header.slice(header.indexOf("{ v: '9.49'"),
      header.indexOf('].filter((rel) => rel.v !== APP_VERSION)'))
    expect(history).not.toMatch(/Admin/i)
    // One conversion only; no h-scroll / switch in the calendar.
    expect(read(join('src', 'lib', 'myanmarAstro.js'))).not.toContain('1954168')
    const cal = read(join('src', 'pages', 'CalendarPage.jsx'))
    expect(cal).not.toContain('overflow-x-auto')
    expect(cal).not.toContain('role="switch"')
    expect(cal).toContain('grid-cols-3')
  })
})
