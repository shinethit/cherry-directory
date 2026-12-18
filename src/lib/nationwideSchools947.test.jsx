// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  APPROVED_SCHOOLS, CLOSED_SCHOOLS, SCHOOL_REGIONS, SCHOOL_LEVELS,
  PAGE_SIZE, EMPTY_FILTERS, filterSchools, townshipsForRegion,
  withRegion, withTab, withCurriculum, activeFilterCount, CURRICULA, CLOSED_ALL,
  filtersFromParams, paramsFromFilters,
} from './nationwideSchools'
import { normalizeFsPath, shellVariantForPath } from './desktopLayout'
import NationwideSchoolsPage from '../pages/NationwideSchoolsPage'

// v9.47 nationwide schools: dataset integrity, filter/cascade/tab
// separation, search (Unicode/Zawgyi/English/AND/address), route/nav,
// page render, and the (F) current-version changelog pins.
// The source JSON is NOT embedded here; decode-identical proof against
// it lives in the build gate record (generator proof log).

vi.mock('../lib/prefetch', () => ({ fetchCategories: vi.fn(async () => []) }))
vi.mock('../lib/supabase', () => ({ supabase: { from: vi.fn() } }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isAdmin: false, isModerator: false, isLoggedIn: false, profile: null }),
}))
vi.mock('../contexts/LangContext', () => ({ useLang: () => ({ lang: 'mm' }) }))

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(join(srcDir, rel), 'utf8')

afterEach(() => cleanup())

describe('v9.47 dataset integrity', () => {
  it('1,747 approved + 2 closed, serials 1-1749 complete and unique', () => {
    expect(APPROVED_SCHOOLS.length).toBe(1747)
    expect(CLOSED_SCHOOLS.length).toBe(2)
    const serials = [...APPROVED_SCHOOLS, ...CLOSED_SCHOOLS]
      .map((s) => s.serial).sort((a, b) => a - b)
    expect(serials).toEqual(Array.from({ length: 1749 }, (_, i) => i + 1))
    expect(CLOSED_SCHOOLS.map((s) => s.serial)).toEqual([75, 76])
    expect(CLOSED_SCHOOLS.map((s) => s.school_name)).toEqual(['PSM', 'Victory'])
    // v2 totals: 2,020 = 1,749 national + 271 international;
    // 2,016 approved, 4 closed across both curricula.
    const intl = CURRICULA[1].dataset
    expect(intl.approved.length).toBe(269)
    expect(intl.closed.length).toBe(2)
    expect(intl.closed.map((x) => x.serial)).toEqual([118, 229])
    expect(CURRICULA[0].dataset.approved.length + intl.approved.length).toBe(2016)
    expect(CLOSED_ALL.length).toBe(4)
  })

  it('no empty name/region/township/level/address; status values exact', () => {
    for (const s of [...APPROVED_SCHOOLS, ...CLOSED_SCHOOLS]) {
      expect(s.school_name).toBeTruthy()
      expect(s.region).toBeTruthy()
      expect(s.township).toBeTruthy()
      expect(s.level_printed).toBeTruthy()
      expect(s.grades_printed).toBeTruthy()
      expect(s.address).toBeTruthy()
      expect(typeof s.note).toBe('string')
    }
    expect(new Set(APPROVED_SCHOOLS.map((s) => s.status))).toEqual(new Set(['ခွင့်ပြု']))
    expect(new Set(CLOSED_SCHOOLS.map((s) => s.status))).toEqual(new Set(['ပိတ်သိမ်း']))
    expect(new Set(CURRICULA[1].dataset.closed.map((s) => s.status)))
      .toEqual(new Set(['ပိတ်သိမ်းခွင့်ပြု']))
    for (const s of CURRICULA[1].dataset.approved) {
      expect(s.curriculum).toBe('နိုင်ငံတကာသင်ရိုး')
      expect(s.school_name).toBeTruthy()
      expect(s.region).toBeTruthy()
      expect(s.township).toBeTruthy()
    }
    expect(SCHOOL_REGIONS.length).toBe(18)
    expect(SCHOOL_LEVELS.length).toBe(6)
  })
})

describe('v9.47 filter / cascade / tab separation / clear-all', () => {
  it('closed schools never appear in approved results and vice versa', () => {
    const approved = filterSchools({ ...EMPTY_FILTERS })
    expect(approved.length).toBe(1747)
    expect(approved.some((s) => s.serial === 75 || s.serial === 76)).toBe(false)
    const closed = filterSchools({ ...EMPTY_FILTERS, tab: 'closed' })
    expect(closed.map((s) => `${s.curriculum}:${s.serial}`)).toEqual([
      'အစိုးရသင်ရိုး:75', 'အစိုးရသင်ရိုး:76',
      'နိုင်ငံတကာသင်ရိုး:118', 'နိုင်ငံတကာသင်ရိုး:229',
    ])
    expect(closed.map((s) => s.status)).toEqual([
      'ပိတ်သိမ်း', 'ပိတ်သိမ်း', 'ပိတ်သိမ်းခွင့်ပြု', 'ပိတ်သိမ်းခွင့်ပြု',
    ])
    // Closed set is the same combined 4 from either curriculum state.
    expect(filterSchools({ ...EMPTY_FILTERS, curriculum: 'international', tab: 'closed' }))
      .toEqual(closed)
    // Even a search that matches a closed school stays in its tab:
    // approved 'Victory' hits are approved schools only.
    const victory = filterSchools({ ...EMPTY_FILTERS, q: 'Victory' })
    expect(victory.length).toBeGreaterThan(0)
    expect(victory.every((s) => s.status === 'ခွင့်ပြု')).toBe(true)
  })

  it('region and level filters narrow with exact verified counts', () => {
    expect(filterSchools({ ...EMPTY_FILTERS, region: 'ရန်ကုန်' }).length).toBe(464)
    expect(filterSchools({ ...EMPTY_FILTERS, region: 'ကချင်' }).length).toBe(101)
    expect(filterSchools({ ...EMPTY_FILTERS, level: 'မူလတန်း' }).length).toBe(360)
    const both = filterSchools({ ...EMPTY_FILTERS, region: 'ရန်ကုန်', level: 'မူလတန်း' })
    expect(both.every((s) => s.region === 'ရန်ကုန်' && s.level_printed === 'မူလတန်း')).toBe(true)
  })

  it('township cascade: only townships in the region; region change resets township', () => {
    const kachin = townshipsForRegion('approved', 'ကချင်')
    expect(kachin).toContain('မြစ်ကြီးနား')
    expect(kachin).not.toContain('တောင်ကြီး')
    expect(townshipsForRegion('approved', '')).toEqual([])
    expect(townshipsForRegion('closed', 'ကချင်')).toEqual(['မြစ်ကြီးနား', 'ဗန်းမော်'])
    expect(townshipsForRegion('closed', 'ရန်ကုန်')).toEqual(['ဗဟန်း', 'ဒဂုံမြို့သစ် (တောင်ပိုင်း)'])
    const f = { ...EMPTY_FILTERS, region: 'ကချင်', township: 'မြစ်ကြီးနား' }
    expect(withRegion(f, 'ရှမ်း(တ)')).toEqual({ ...f, region: 'ရှမ်း(တ)', township: '' })
  })

  it('tab change drops region/township/level; clear-all is EMPTY_FILTERS', () => {
    const f = { curriculum: 'national', tab: 'approved', q: 'x', region: 'ကချင်', township: 'မြစ်ကြီးနား', level: 'မူလတန်း' }
    expect(withTab(f, 'closed')).toEqual({ ...f, tab: 'closed', region: '', township: '', level: '' })
    expect(activeFilterCount(f)).toBe(3)
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0)
    expect(filterSchools(EMPTY_FILTERS).length).toBe(1747)
  })

  it('URL params round-trip', () => {
    const f = { curriculum: 'international', tab: 'closed', q: 'PSM', region: 'ကချင်', township: 'မြစ်ကြီးနား', level: 'အလယ်တန်း' }
    expect(filtersFromParams(new URLSearchParams(paramsFromFilters(f)))).toEqual(f)
    expect(paramsFromFilters(EMPTY_FILTERS)).toEqual({})
    expect(filtersFromParams(new URLSearchParams('tab=bogus')).tab).toBe('approved')
  })
})

describe('v9.47 curriculum dimension', () => {
  it('two curricula registered; national carries 1,747 + 2', () => {
    expect(CURRICULA.map((c) => c.id)).toEqual(['national', 'international'])
    expect(CURRICULA.map((c) => c.label)).toEqual(['အစိုးရသင်ရိုး', 'နိုင်ငံတကာသင်ရိုး'])
    expect(CURRICULA[0].dataset.approved.length).toBe(1747)
    expect(CURRICULA[0].dataset.closed.length).toBe(2)
    expect(CURRICULA[1].dataset.approved.length).toBe(269)
    expect(CURRICULA[1].dataset.closed.length).toBe(2)
  })

  it('curriculum-aware filter/search/counts; closed never in either approved set', () => {
    expect(filterSchools({ ...EMPTY_FILTERS, curriculum: 'international' }).length).toBe(269)
    expect(filterSchools({ ...EMPTY_FILTERS, curriculum: 'international', region: 'ရန်ကုန်' }).length)
      .toBeGreaterThan(0)
    // No cross-mixing: a national-only school is absent from IS results.
    expect(filterSchools({ ...EMPTY_FILTERS, curriculum: 'international', q: 'Hting-Nu' })).toEqual([])
    expect(filterSchools({ ...EMPTY_FILTERS, curriculum: 'international', q: 'ILBC' }).length)
      .toBeGreaterThan(0)
    const isApproved = filterSchools({ ...EMPTY_FILTERS, curriculum: 'international' })
    expect(isApproved.every((x) => x.status === 'ခွင့်ပြု')).toBe(true)
    expect(isApproved.some((x) => x.serial === 118 || x.serial === 229)).toBe(false)
    expect(filterSchools({ ...EMPTY_FILTERS, curriculum: 'bogus' }).length).toBe(1747)
  })

  it('curriculum change resets tab + filters, keeps search', () => {
    const f = { curriculum: 'national', tab: 'closed', q: 'x', region: 'ကချင်', township: 'မြစ်ကြီးနား', level: 'မူလတန်း' }
    expect(withCurriculum(f, 'international')).toEqual({
      curriculum: 'international', tab: 'approved', q: 'x', region: '', township: '', level: '',
    })
  })
})

describe('v9.47 search', () => {
  it('Unicode name/address/township hits', () => {
    expect(filterSchools({ ...EMPTY_FILTERS, q: 'ရှဒေါင်' }).map((s) => s.serial)).toContain(1)
    const township = filterSchools({ ...EMPTY_FILTERS, q: 'မြစ်ကြီးနား' })
    expect(township.length).toBeGreaterThan(0)
    expect(township.every((s) => s.status === 'ခွင့်ပြု')).toBe(true)
  })

  it('Zawgyi query matches the Unicode dataset (myanmarVariants reuse)', () => {
    // Zawgyi encoding of မြစ်ကြီးနား, as codepoints so this file stays
    // unambiguous: U+103B U+1019 U+1005 U+1039 U+1080 U+1000 U+102E
    // U+1038 U+1014 U+102C U+1038
    const zg = 'ျမစ္ႀကီးနား'
    const hits = filterSchools({ ...EMPTY_FILTERS, q: zg })
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.map((s) => s.serial)).toContain(1)
  })

  it('English is case-insensitive; multi-word is AND', () => {
    expect(filterSchools({ ...EMPTY_FILTERS, q: 'hting-nu' }).map((s) => s.serial)).toEqual([1])
    expect(filterSchools({ ...EMPTY_FILTERS, q: 'HTING' }).map((s) => s.serial)).toEqual([1])
    expect(filterSchools({ ...EMPTY_FILTERS, q: 'Hting-Nu မြစ်ကြီးနား' }).map((s) => s.serial)).toEqual([1])
    expect(filterSchools({ ...EMPTY_FILTERS, q: 'Hting-Nu ဗန်းမော်' })).toEqual([])
    expect(filterSchools({ ...EMPTY_FILTERS, tab: 'closed', q: 'psm' }).map((s) => s.serial)).toEqual([75])
    expect(filterSchools({ ...EMPTY_FILTERS, tab: 'closed', q: 'warriors' }).map((s) => s.serial)).toEqual([118])
  })
})

describe('v9.47 route / nav (public, BottomNav untouched)', () => {
  it('/nationwide-schools is a public lazy route, two-column shell', () => {
    const app = read('App.jsx')
    expect(app).toContain("const NationwideSchoolsPage = lazyWithRetry(() => import('./pages/NationwideSchoolsPage'))")
    expect(app).toContain('<Route path="/nationwide-schools" element={<NationwideSchoolsPage />} />')
    expect(app).not.toContain('RequireAdmin><NationwideSchoolsPage')
    expect(shellVariantForPath('/nationwide-schools')).toBe('two')
  })

  it('v9.48: standalone nav entries removed; entry is the Education row', () => {
    // User order 2026-12-15: schools live under the Education
    // category, not as a standalone sidebar/drawer/Community link.
    expect(read(join('components', 'Header.jsx'))).not.toContain("path: '/nationwide-schools'")
    expect(read(join('components', 'DesktopRails.jsx'))).not.toContain("path: '/nationwide-schools'")
    expect(read(join('pages', 'CommunityPage.jsx'))).not.toContain("path: '/nationwide-schools'")
    const dir = read(join('pages', 'DirectoryPage.jsx'))
    expect(dir).toContain('data-testid="education-schools-row"')
    expect(dir).toContain("name === 'Education'")
    expect(dir).toContain("name_mm === 'ပညာရေး'")
  })

  it('BottomNav still 5 items; Home tiles and global search untouched', () => {
    const bottom = read(join('components', 'BottomNav.jsx'))
    const items = bottom.slice(bottom.indexOf('const navItems = ['), bottom.indexOf(']', bottom.indexOf('const navItems = [')))
    expect((items.match(/path: '/g) || []).length).toBe(5)
    expect(bottom).not.toContain('nationwide-schools')
    expect(read(join('pages', 'HomePage.jsx'))).not.toContain('nationwide-schools')
    expect(read(join('pages', 'SearchPage.jsx'))).not.toContain('nationwide-schools')
  })

  it('dataset imported only via the lazy section path (no public json)', () => {
    const lib = read(join('lib', 'nationwideSchools.js'))
    expect(lib).toContain("from '../data/nationwideSchools.data.js'")
    const section = read(join('components', 'NationwideSchoolsSection.jsx'))
    expect(section).toContain("from '../lib/nationwideSchools'")
    expect(section).not.toContain('supabase')
    // v9.48: the standalone page is a thin wrapper; DirectoryPage
    // lazy-loads the section so the dataset stays out of its chunk.
    const page = read(join('pages', 'NationwideSchoolsPage.jsx'))
    expect(page).toContain('NationwideSchoolsSection')
    expect(page).not.toContain("from '../lib/nationwideSchools'")
    const dir = read(join('pages', 'DirectoryPage.jsx'))
    expect(dir).toContain("import('../components/NationwideSchoolsSection')")
    expect(dir).not.toContain("from '../lib/nationwideSchools'")
    expect(dir).not.toContain("from '../data/nationwideSchools")
  })

  it('Windows backslash path normalisation (unit case)', () => {
    const win = 'D:\\cherry-directory-main\\src\\pages\\NationwideSchoolsPage.jsx'
    expect(normalizeFsPath(win).endsWith('pages/NationwideSchoolsPage.jsx')).toBe(true)
    expect(normalizeFsPath(join(srcDir, 'pages', 'NationwideSchoolsPage.jsx'))
      .endsWith('pages/NationwideSchoolsPage.jsx')).toBe(true)
  })
})

describe('v9.47 page render', () => {
  function renderPage(route = '/nationwide-schools') {
    return render(
      <MemoryRouter initialEntries={[route]}>
        <NationwideSchoolsPage />
      </MemoryRouter>,
    )
  }

  it('approved tab: title, info tip, counts, first slice of 20 only', () => {
    const { container } = renderPage()
    expect(screen.getByText('နိုင်ငံတစ်ဝန်း ကျောင်းစာရင်း')).toBeTruthy()
    expect(screen.getByTestId('info-tip-btn')).toBeTruthy()
    expect(screen.getByText('အစိုးရသင်ရိုး (1,747)')).toBeTruthy()
    expect(screen.getByText('နိုင်ငံတကာသင်ရိုး (269)')).toBeTruthy()
    expect(screen.getByText('ပိတ်သိမ်း (4)')).toBeTruthy()
    expect(screen.getByText('ရလဒ် 1,747 ကျောင်း')).toBeTruthy()
    expect(container.querySelectorAll('article').length).toBe(PAGE_SIZE)
    fireEvent.click(screen.getByText(/နောက်ထပ် ပြရန်/))
    expect(container.querySelectorAll('article').length).toBe(PAGE_SIZE * 2)
  })

  it('info tip opens the source + caveat text', () => {
    renderPage()
    fireEvent.click(screen.getByTestId('info-tip-btn'))
    const panel = screen.getByTestId('info-tip-panel')
    expect(panel.textContent).toContain('MSSK')
    expect(panel.textContent).toContain('ပညာရေးဝန်ကြီးဌာန')
    expect(panel.textContent).toContain('အငြင်းပွားမှုရှိသည်')
  })

  it('closed tab shows the combined 4 closed schools, statuses as printed', () => {
    const { container } = renderPage()
    fireEvent.click(screen.getByText('ပိတ်သိမ်း (4)'))
    expect(screen.getByText('ရလဒ် 4 ကျောင်း')).toBeTruthy()
    expect(container.querySelectorAll('article').length).toBe(4)
    expect(screen.getByText('PSM')).toBeTruthy()
    expect(screen.getByText('Victory')).toBeTruthy()
    expect(screen.getByText(/Warriors International School/)).toBeTruthy()
    expect(screen.getAllByText('ပိတ်သိမ်းခွင့်ပြု').length).toBeGreaterThanOrEqual(2)
  })

  it('international tab: 269 approved, source label switches', () => {
    renderPage()
    fireEvent.click(screen.getByText('နိုင်ငံတကာသင်ရိုး (269)'))
    expect(screen.getByText('ရလဒ် 269 ကျောင်း')).toBeTruthy()
    fireEvent.click(screen.getByTestId('info-tip-btn'))
    expect(screen.getByTestId('info-tip-panel').textContent).toContain('moe.gov.mm')
  })

  it('search + empty state + clear-all', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('ကျောင်းရှာရန်'), { target: { value: 'Hting-Nu' } })
    expect(screen.getByText('ရလဒ် 1 ကျောင်း')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('ကျောင်းရှာရန်'), { target: { value: 'zzzznope' } })
    expect(screen.getByText('ရှာနေသော ကျောင်း မတွေ့ပါ')).toBeTruthy()
    fireEvent.click(screen.getAllByText('အားလုံး ပြန်ရှင်းရန်')[0])
    expect(screen.getByText('ရလဒ် 1,747 ကျောင်း')).toBeTruthy()
  })

  it('phone filter toggle + region cascade resets township', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /စစ်ထုတ်ရန်/ }))
    const region = screen.getByLabelText('တိုင်း/ပြည်နယ်')
    const township = screen.getByLabelText('မြို့နယ်')
    expect(township.disabled).toBe(true)
    fireEvent.change(region, { target: { value: 'ကချင်' } })
    expect(township.disabled).toBe(false)
    fireEvent.change(township, { target: { value: 'မြစ်ကြီးနား' } })
    expect(screen.getByRole('button', { name: /စစ်ထုတ်ရန် \(2\)/ })).toBeTruthy()
    fireEvent.change(region, { target: { value: 'ရန်ကုန်' } })
    expect(township.value).toBe('')
    expect(screen.getByText('ရလဒ် 464 ကျောင်း')).toBeTruthy()
  })

  it('deep link params: closed tab + international from URL', () => {
    renderPage('/nationwide-schools?tab=closed')
    expect(screen.getByText('ရလဒ် 4 ကျောင်း')).toBeTruthy()
    cleanup()
    renderPage('/nationwide-schools?curr=international')
    expect(screen.getByText('ရလဒ် 269 ကျောင်း')).toBeTruthy()
  })
})

// v9.47 (F) CHANGELOG — current-version pins (roll-forward pattern):
// the 9.47 entry in version-changes.json matches the Header.jsx
// history entry (Burmese), zero Admin, the offline fallback leads
// with the same items, the modal lead date is current, and the whole
// public history carries no Admin wording.
const CHANGES_MY_947 = [
  'နိုင်ငံတစ်ဝန်း ကျောင်းစာရင်း စာမျက်နှာ အသစ် — ၂၀၂၆–၂၀၂၇ ပညာသင်နှစ် အစိုးရသင်ရိုး ခွင့်ပြုချက်ရ ကိုယ်ပိုင်ကျောင်း ၁,၇၄၇ ကျောင်းနှင့် နိုင်ငံတကာသင်ရိုး ခွင့်ပြုချက်ရ ကျောင်း ၂၆၉ ကျောင်း (စာရင်းဝင် စုစုပေါင်း ၂,၀၂၀ ကျောင်း) ကို တိုင်း/ပြည်နယ်၊ မြို့နယ်၊ ကျောင်းအဆင့် အလိုက် ရှာဖွေ စစ်ထုတ်ကြည့်နိုင်ပြီ',
  'ပိတ်သိမ်းခံရသော ကျောင်း ၄ ကျောင်းစာရင်းကို သီးသန့် tab ဖြင့် ပြထားသည်',
  'ကျောင်းအမည်၊ လိပ်စာ၊ မြို့နယ်ဖြင့် ရှာနိုင်ပြီး ရလဒ်အရေအတွက်လည်း ပြပေးမည်',
]
const CHANGES_EN_947 = [
  'New Nationwide Schools page — browse 1,747 approved national-curriculum and 269 approved international-curriculum private schools for 2026–2027 (2,020 listed in total) by region/state, township and school level',
  'The 4 closed schools are shown in their own separate tab',
  'Search by school name, address or township, with the result count shown',
]

describe('v9.47 (F) CHANGELOG — 9.47 entry, Header match, zero Admin', () => {
  it('(F) version-changes.json 9.47 entry matches the Header.jsx 9.47 entry, zero Admin', () => {
    const rootDir = join(srcDir, '..')
    const changes = JSON.parse(readFileSync(join(rootDir, 'version-changes.json'), 'utf8'))
    expect(changes['9.47']).toBeTruthy()
    expect(changes['9.47'].changesMy).toEqual(CHANGES_MY_947)
    expect(changes['9.47'].changesEn).toEqual(CHANGES_EN_947)
    const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'))
    expect(pkg.version).toBe('9.49')
    const header = read(join('components', 'Header.jsx'))
    expect(header).toContain("{ v: '9.47', date: '2026-12-15'")
    for (const item of CHANGES_MY_947) {
      expect(header).toContain(item)
    }
    const entry = header.slice(header.indexOf("{ v: '9.47'"), header.indexOf("{ v: '9.46'"))
    expect(entry).not.toMatch(/Admin/i)
    expect(JSON.stringify(changes['9.47'])).not.toMatch(/Admin/i)
    // v9.49 roll-forward: lead date + fallback now belong to 9.49
    // (pinned in calendar949.test.jsx (F)); history still zero Admin.
    const lead = header.slice(header.indexOf('v{APP_VERSION}'), header.indexOf("{ v: '9.49'"))
    expect(lead).toContain('2026-12-18')
    const history = header.slice(header.indexOf("{ v: '9.49'"), header.indexOf('].filter((rel) => rel.v !== APP_VERSION)'))
    expect(history).not.toMatch(/Admin/i)
  })
})
