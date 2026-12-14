// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import CalendarPage from './CalendarPage'
import { HelpPage } from './InfoPages'

// v9.45 — calendar overlays (market day / Myanmar calendar / public
// holidays) on the existing /calendar: three toggle chips, all ON by
// default, persisted in localStorage cd_cal_overlays via safeStorage,
// corrupt/absent storage falls back to defaults, all-off renders as
// before (no legend/subtitle/panel lines, no cell-height change).
// System time is frozen at 2027-04-14 (Thingyan အကျနေ့, တောင်ကြီး
// market day, နှောင်းတန်ခူး လဆန်း ၈) so every overlay fact is exact.
//
// NOTE: this file has NO filesystem-path comparisons at all (no
// path.relative / path.join / readdir comparisons on file paths) —
// the only node:path use is locating version-changes.json /
// Header.jsx / package.json for static assertions, read with
// readFileSync, never compared as paths — so the 9.19/9.25
// backslash-path rule does not apply here.

const { LANG, STABLE_AUTH } = vi.hoisted(() => ({
  LANG: { current: 'mm' },
  STABLE_AUTH: { isLoggedIn: false, user: null, isModerator: false, isAdmin: false },
}))

const EVENT = {
  id: 'ev1',
  title: 'Test Event',
  title_mm: 'စမ်းသပ် ပွဲ',
  cover_url: null,
  event_start: '2027-04-14T10:00:00+06:30',
  event_end: null,
  event_location: 'Taunggyi',
  type: 'event',
  status: 'published',
  author_id: 'someone-else',
  category_id: null,
}

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => STABLE_AUTH,
}))
vi.mock('../contexts/LangContext', () => ({ useLang: () => ({ lang: LANG.current }) }))
vi.mock('../contexts/AppConfigContext', () => ({
  useAppConfig: () => ({ app_name: 'Cherry Directory', app_city: 'တောင်ကြီးမြို့' }),
}))
vi.mock('../lib/toast', () => ({ showError: vi.fn(), showSuccess: vi.fn() }))

vi.mock('../lib/supabase', () => ({
  supabase: {
    from(table) {
      const state = { table, maybeSingle: false, limitCalled: false }
      const b = {
        select() { return b },
        eq() { return b },
        is() { return b },
        order() { return b },
        range() { return b },
        limit() { state.limitCalled = true; return b },
        in() { return b },
        or() { return b },
        lt() { return b },
        gte() { return b },
        abortSignal() { return b },
        maybeSingle() { state.maybeSingle = true; return b },
        single() { return b },
        upsert() { return b },
        delete() { return b },
        match() { return b },
        insert() { return b },
        then(resolve) {
          if (state.table === 'posts') {
            resolve({ data: state.limitCalled ? [] : [EVENT], error: null })
            return
          }
          resolve({ data: [], error: null })
        },
      }
      return b
    },
  },
}))

function renderCalendar() {
  return render(
    <MemoryRouter initialEntries={['/calendar']}>
      <CalendarPage />
    </MemoryRouter>
  )
}

function switches() {
  return screen.getAllByRole('switch')
}

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  LANG.current = 'mm'
  window.localStorage.removeItem('cd_cal_overlays')
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(new Date(2027, 3, 14, 12, 0, 0))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('v9.45 (A) OVERLAYS — defaults all ON, exact April 2027 facts', () => {
  it('three chips, all aria-checked, panel + subtitle + legend exact', async () => {
    renderCalendar()
    const chips = switches()
    expect(chips.length).toBe(3)
    expect(chips.map(c => c.getAttribute('aria-checked'))).toEqual(['true', 'true', 'true'])
    expect(screen.getAllByText('ဈေးနေ့').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('မြန်မာပြက္ခဒိန်')).toBeTruthy()
    expect(screen.getAllByText('ရုံးပိတ်ရက်').length).toBeGreaterThanOrEqual(1)
    // Month subtitle straddling Thingyan shows both Myanmar years.
    expect(screen.getByText('မြန်မာ ၁၃၈၈–၈၉ · တပေါင်း / နှောင်းတန်ခူး / တန်ခူး')).toBeTruthy()
    // Selected day (today, Apr 14) panel lines.
    await waitFor(() => expect(screen.getByText(/မြန်မာရက် — ၁၃၈၈ နှောင်းတန်ခူး လဆန်း ၈ ရက်/)).toBeTruthy(), { timeout: 5000 })
    expect(screen.getByText(/ရုံးပိတ်ရက် — သင်္ကြန်အကျနေ့/)).toBeTruthy()
    // Legend: Taunggyi market, full/new moon, holiday, event day.
    expect(screen.getByText('လပြည့်')).toBeTruthy()
    expect(screen.getByText('လကွယ်')).toBeTruthy()
    expect(screen.getByText('Event ရှိသောနေ့')).toBeTruthy()
    // Day button aria-label carries the enabled overlay facts.
    const apr14 = screen.getByLabelText(/14 .*တောင်ကြီး ဈေးနေ့.*နှောင်းတန်ခူး လဆန်း ၈.*သင်္ကြန်အကျနေ့/)
    expect(apr14).toBeTruthy()
    // Selected holiday: number white on brand, not red.
    const num = [...apr14.querySelectorAll('span')].find(el => el.textContent === '14')
    expect(num.className).toContain('text-white')
    expect(num.className).not.toContain('text-red-400')
    // Overlay cells carry the uniform min-height.
    expect(apr14.className).toContain('min-h-[54px]')
  }, 20000)

  it('today+holiday unselected: gold tint + red number; Taunggyi town gold', async () => {
    renderCalendar()
    const apr14 = await screen.findByLabelText(/14 .*သင်္ကြန်အကျနေ့/)
    // Select Apr 15 instead so Apr 14 is today-but-not-selected.
    fireEvent.click(screen.getByLabelText(/15 .*သင်္ကြန်အကြတ်နေ့/))
    await waitFor(() => expect(screen.getByText(/ရုံးပိတ်ရက် — သင်္ကြန်အကြတ်နေ့/)).toBeTruthy(), { timeout: 5000 })
    expect(apr14.className).toContain('bg-gold-500/15')
    const num = [...apr14.querySelectorAll('span')].find(el => el.textContent === '14')
    expect(num.className).toContain('text-red-400')
    const town = [...apr14.querySelectorAll('span')].find(el => el.textContent === 'တောင်ကြီး')
    expect(town.className).toContain('text-gold-400')
  }, 20000)

  it('week view carries the overlay line per day', async () => {
    renderCalendar()
    fireEvent.click(screen.getByText('ပတ်'))
    await waitFor(() => expect(screen.getAllByText(/သင်္ကြန်အကျနေ့/).length).toBeGreaterThanOrEqual(1), { timeout: 5000 })
    expect(screen.getAllByText(/နှောင်းတန်ခူး လဆန်း ၈/).length).toBeGreaterThanOrEqual(1)
  }, 20000)

  it('EN chips and panel strings', async () => {
    LANG.current = 'en'
    renderCalendar()
    expect(screen.getByText('Market day')).toBeTruthy()
    expect(screen.getByText('Myanmar calendar')).toBeTruthy()
    expect(screen.getByText('Public holidays')).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/Myanmar date — 1388 Late Tagu waxing 8/)).toBeTruthy(), { timeout: 5000 })
    expect(screen.getByText(/Public holiday — Thingyan Day/)).toBeTruthy()
    expect(screen.getAllByText('Taunggyi').length).toBeGreaterThanOrEqual(1)
  }, 20000)
})

describe('v9.45 (B) TOGGLES — persistence, corrupt storage, all-off', () => {
  it('toggling persists to cd_cal_overlays and flips aria-checked', async () => {
    renderCalendar()
    fireEvent.click(switches()[0])
    expect(switches()[0].getAttribute('aria-checked')).toBe('false')
    expect(JSON.parse(window.localStorage.getItem('cd_cal_overlays')))
      .toEqual({ market: false, myanmar: true, holidays: true })
    // Market legend/panel gone, others stay.
    expect(screen.queryByText(/တောင်ကြီး ဈေးနေ့/)).toBeNull()
    expect(screen.getByText(/ရုံးပိတ်ရက် — သင်္ကြန်အကျနေ့/)).toBeTruthy()
  }, 20000)

  it('stored all-off renders as before: no legend/subtitle/panel/cell-height', async () => {
    window.localStorage.setItem('cd_cal_overlays', JSON.stringify({ market: false, myanmar: false, holidays: false }))
    const { container } = renderCalendar()
    expect(switches().map(c => c.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false'])
    expect(screen.queryByText('လပြည့်')).toBeNull()
    expect(screen.queryByText('Event ရှိသောနေ့')).toBeNull()
    expect(screen.queryByText(/မြန်မာ ၁၃၈၈/)).toBeNull()
    expect(screen.queryByText(/မြန်မာရက် —/)).toBeNull()
    expect(screen.queryByText(/ရုံးပိတ်ရက် —/)).toBeNull()
    expect(container.innerHTML).not.toContain('min-h-[54px]')
    expect(container.innerHTML).not.toContain('text-red-400')
    // Day buttons carry no aria-label in all-off mode (as before).
    const dayBtns = [...container.querySelectorAll('button')].filter(b => /^\d+$/.test(b.textContent.trim()))
    expect(dayBtns.length).toBeGreaterThanOrEqual(28)
    for (const b of dayBtns) expect(b.getAttribute('aria-label')).toBeNull()
    // Event dots still render (Apr 14 event), without the spacer row.
    await waitFor(() => expect(screen.getByText('စမ်းသပ် ပွဲ')).toBeTruthy(), { timeout: 5000 })
    expect(container.innerHTML).not.toContain('h-1 flex-wrap')
  }, 20000)

  it('corrupt storage falls back to all-ON defaults', async () => {
    window.localStorage.setItem('cd_cal_overlays', '{not json')
    renderCalendar()
    expect(switches().map(c => c.getAttribute('aria-checked'))).toEqual(['true', 'true', 'true'])
    cleanup()
    window.localStorage.setItem('cd_cal_overlays', JSON.stringify({ market: 'yes' }))
    renderCalendar()
    expect(switches().map(c => c.getAttribute('aria-checked'))).toEqual(['true', 'true', 'true'])
  }, 20000)

  it('partial stored value honours booleans, defaults the rest', async () => {
    window.localStorage.setItem('cd_cal_overlays', JSON.stringify({ holidays: false }))
    renderCalendar()
    expect(switches().map(c => c.getAttribute('aria-checked'))).toEqual(['true', 'true', 'false'])
    expect(screen.queryByText(/ရုံးပိတ်ရက် —/)).toBeNull()
  }, 20000)
})

describe('v9.45 (C) HELP — ပြက္ခဒိန် သုံးနည်း rewrite', () => {
  it('Help shows the new title and toggle steps, no Event Calendar title', () => {
    render(<MemoryRouter initialEntries={['/help']}><HelpPage /></MemoryRouter>)
    expect(screen.getByText('ပြက္ခဒိန် သုံးနည်း')).toBeTruthy()
    expect(screen.queryByText('Event Calendar သုံးနည်း')).toBeNull()
    expect(screen.getByText(/အပေါ်က ခလုတ် သုံးခုဖြင့် ဈေးနေ့၊ မြန်မာရက်စွဲနှင့် ရုံးပိတ်ရက်များကို ဖွင့်\/ပိတ် ကြည့်နိုင်သည်/)).toBeTruthy()
    expect(screen.getByText(/ရက်စွဲ အနီရောင် ဆိုရင် ရုံးပိတ်ရက်၊ ရွှေရောင် အစက်က လပြည့်၊ အဝိုင်းက လကွယ်/)).toBeTruthy()
    expect(screen.getByText(/ရုံးပိတ်ရက်များသည် တရားဝင် ကြေညာချက်အတိုင်း ဖြစ်ပြီး/)).toBeTruthy()
  })
})

// v9.45 (F) CHANGELOG — the 9.45 entry in version-changes.json matches
// the Header.jsx history entry (Burmese), zero Admin, the offline
// fallback leads with the same items, and the public history carries
// no Admin wording anywhere. Follows the 9.44 (F) pattern; the
// current-version pins moved here from Fixes944.test.jsx.
const CHANGES_MY_945 = [
  'ပြက္ခဒိန်မှာ ဈေးနေ့ ပြနိုင်ပြီ — ရွှေညောင် → ညောင်ရွှေ → ဟိုပုံး → တောင်ကြီး → တောင်နီ ၅ ရက် အလှည့်ကျ၊ တောင်ကြီးနေ့ကို ရွှေရောင်ဖြင့် ပြသည်',
  'မြန်မာရက်စွဲ ပြနိုင်ပြီ — လဆန်း/လပြည့်/လဆုတ်/လကွယ် အပါအဝင်',
  'မြန်မာနိုင်ငံ ရုံးပိတ်ရက်များ ပြနိုင်ပြီ — ပိတ်ရက်ကို အနီရောင်ဖြင့် ပြသည်',
  'အပေါ်က ခလုတ် သုံးခုဖြင့် တစ်ခုချင်း ဖွင့်/ပိတ် ရွေးနိုင်သည်',
]
const CHANGES_EN_945 = [
  'Market days now show on the calendar — Shwe Nyaung → Nyaung Shwe → Hopone → Taunggyi → Taung Ni, every 5 days; Taunggyi day in gold',
  'Myanmar dates now show — waxing/full moon/waning/new moon',
  'Myanmar public holidays now show — holiday dates in red',
  'Use the three buttons at the top to show or hide each one',
]

describe('v9.45 (F) CHANGELOG — 9.45 entry, Header match, zero Admin', () => {
  it('(F) version-changes.json 9.45 entry matches the Header.jsx 9.45 entry, zero Admin', () => {
    const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
    const changes = JSON.parse(readFileSync(join(rootDir, 'version-changes.json'), 'utf8'))
    expect(changes['9.45']).toBeTruthy()
    expect(changes['9.45'].changesMy).toEqual(CHANGES_MY_945)
    expect(changes['9.45'].changesEn).toEqual(CHANGES_EN_945)
    const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'))
    expect(pkg.version).toBe('9.45')
    const header = readFileSync(join(rootDir, 'src', 'components', 'Header.jsx'), 'utf8')
    expect(header).toContain("{ v: '9.45', date: '2026-12-13'")
    for (const item of CHANGES_MY_945) {
      expect(header).toContain(item)
    }
    const entry = header.slice(header.indexOf("{ v: '9.45'"), header.indexOf("{ v: '9.44'"))
    expect(entry).not.toMatch(/Admin/i)
    expect(JSON.stringify(changes['9.45'])).not.toMatch(/Admin/i)
    // The modal's lead block (v{APP_VERSION} badge) must carry the
    // CURRENT version's date, not the previous version's.
    const lead = header.slice(header.indexOf('v{APP_VERSION}'), header.indexOf("{ v: '9.45'"))
    expect(lead).toContain('2026-12-13')
    // The offline fallback constant carries the same 9.45 items.
    expect(header).toContain('LEAD_FALLBACK_MY_945')
    const fallback = header.slice(header.indexOf('LEAD_FALLBACK_MY_945 = ['), header.indexOf('LEAD_FALLBACK_MY_945 = [') + 2000)
    for (const item of CHANGES_MY_945) {
      expect(fallback).toContain(item)
    }
    // Q8 scrub: the whole public history array is Admin-free.
    const history = header.slice(header.indexOf("{ v: '9.45'"), header.indexOf('].filter((rel) => rel.v !== APP_VERSION)'))
    expect(history).not.toMatch(/Admin/i)
  })
})
