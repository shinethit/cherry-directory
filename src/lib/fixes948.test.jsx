// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import InfoTip from '../components/InfoTip'
import TierBadge from '../components/TierBadge'
import { ConfirmProvider, openConfirm } from '../components/ConfirmModal'
import { normalizeFsPath } from './desktopLayout'

// v9.48: E2E tap audit fixes + nationwide schools under Education.
// Every pin here is a defect proven in the harness/code audit
// (report in the build gate record), not a style preference.

vi.mock('../lib/prefetch', () => ({ fetchCategories: vi.fn(async () => []) }))
vi.mock('../lib/supabase', () => ({ supabase: { from: vi.fn() } }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isAdmin: false, isModerator: false, isLoggedIn: false, profile: null }),
}))
vi.mock('../contexts/LangContext', () => ({ useLang: () => ({ lang: 'mm' }) }))

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(join(srcDir, rel), 'utf8')

afterEach(() => cleanup())

describe('v9.48 InfoTip no longer eats taps', () => {
  it('panel is pointer-events-none; outside tap and Escape close it', () => {
    render(
      <div>
        <InfoTip text="ရှင်းလင်းချက်" lang="mm" />
        <button type="button">အောက်ခလုတ်</button>
      </div>,
    )
    fireEvent.click(screen.getByTestId('info-tip-btn'))
    const panel = screen.getByTestId('info-tip-panel')
    expect(panel.className).toContain('pointer-events-none')
    // Outside pointerdown closes (the tap that used to be swallowed).
    fireEvent.pointerDown(screen.getByText('အောက်ခလုတ်'))
    expect(screen.queryByTestId('info-tip-panel')).toBeNull()
    // Escape closes too.
    fireEvent.click(screen.getByTestId('info-tip-btn'))
    expect(screen.getByTestId('info-tip-panel')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByTestId('info-tip-panel')).toBeNull()
  })

  it('panel flips right-aligned near the right edge instead of clipping', () => {
    const { container } = render(<InfoTip text="x" lang="en" />)
    const wrap = container.querySelector('span.relative')
    vi.spyOn(wrap, 'getBoundingClientRect').mockReturnValue({
      left: window.innerWidth - 40, right: window.innerWidth - 8,
      top: 0, bottom: 32, width: 32, height: 32,
    })
    fireEvent.click(screen.getByTestId('info-tip-btn'))
    expect(screen.getByTestId('info-tip-panel').className).toContain('right-0')
  })
})

describe('v9.48 TierBadge popover same tap fix', () => {
  it('outside tap closes; panel is pointer-events-none', () => {
    const { container } = render(
      <div>
        <TierBadge points={10} lang="mm" />
        <button type="button">အပြင်</button>
      </div>,
    )
    fireEvent.click(screen.getByRole('button', { name: /အဆင့် အကြောင်း/ }))
    const panel = container.querySelector('.pointer-events-none')
    expect(panel).toBeTruthy()
    fireEvent.pointerDown(screen.getByText('အပြင်'))
    expect(container.querySelector('.pointer-events-none')).toBeNull()
  })
})

describe('v9.48 Admin FAB no longer covers Chat send', () => {
  it('BottomNav hides the Admin FAB on /chat (Submit FAB precedent)', () => {
    const bottom = read(join('components', 'BottomNav.jsx'))
    expect(bottom).toContain("location.pathname !== '/chat'")
    // Both FABs carry the /chat exclusion now.
    expect((bottom.match(/pathname !== '\/chat'/g) || []).length).toBeGreaterThanOrEqual(2)
  })
})

describe('v9.48 form dead-ends fixed', () => {
  it('EditListing form is noValidate (native URL bubble blocked Save silently)', () => {
    const edit = read(join('pages', 'EditListingPage.jsx'))
    expect(edit).toContain('<form id="edit-listing-form" onSubmit={handleSave} noValidate')
  })

  it('category loads have timeout + visible retry in Submit/Edit/BulkImport', () => {
    for (const page of ['SubmitListingPage.jsx', 'EditListingPage.jsx', 'BulkImportPage.jsx']) {
      const src = read(join('pages', page))
      expect(src, page).toContain('categoriesError')
      expect(src, page).toContain('အမျိုးအစားများ တင်မရသေးပါ')
      expect(src, page).toContain('ပြန်ကြိုးစားမည်')
    }
    const submit = read(join('pages', 'SubmitListingPage.jsx'))
    expect(submit).toContain("import { withTimeout } from '../lib/withTimeout'")
    const bulk = read(join('pages', 'BulkImportPage.jsx'))
    expect(bulk).toContain("import { withTimeout } from '../lib/withTimeout'")
  })

  it('BulkImport file label does not double-activate; same-file reselect works', () => {
    const bulk = read(join('pages', 'BulkImportPage.jsx'))
    expect(bulk).not.toContain('onClick={() => fileRef.current?.click()}')
    expect(bulk).toContain("e.target.value = ''")
    const ui = read(join('components', 'UI.jsx'))
    expect(ui).toContain("e.target.value = '' // v9.48")
  })

  it('Submit double-tap guard is set before the duplicate check', () => {
    const submit = read(join('pages', 'SubmitListingPage.jsx'))
    const guard = submit.indexOf('submitGuardRef.current = true')
    const dup = submit.indexOf('await checkDuplicates()')
    expect(guard).toBeGreaterThan(-1)
    expect(dup).toBeGreaterThan(guard)
  })

  it('select-dark draws a chevron in both themes', () => {
    const css = read('index.css')
    expect((css.match(/\.select-dark \{[^}]*background-image/g) || []).length)
      .toBeGreaterThanOrEqual(1)
    expect(css).toContain('html:not(.dark) .select-dark')
  })
})

describe('v9.48 ConfirmModal double-open', () => {
  it('second confirm resolves the first as cancelled instead of hanging', async () => {
    render(
      <ConfirmProvider>
        <div>app</div>
      </ConfirmProvider>,
    )
    let first
    act(() => { first = openConfirm('first?') })
    let second
    act(() => { second = openConfirm('second?') })
    await expect(first).resolves.toBe(false)
    // Cancel the second via its button so nothing dangles.
    fireEvent.click(screen.getByText('မလုပ်တော့ပါ'))
    await expect(second).resolves.toBe(false)
  })
})

describe('v9.48 PostDetailPage crash', () => {
  it('main component binds lang via useLang (title render crashed)', () => {
    const src = read(join('pages', 'PostDetailPage.jsx'))
    const main = src.slice(src.indexOf('export default function PostDetailPage'))
    expect(main).toContain('const { lang } = useLang()')
  })
})

describe('v9.48 schools under Education', () => {
  it('DirectoryPage: Education row first, section lazy, back path present', () => {
    const dir = read(join('pages', 'DirectoryPage.jsx'))
    expect(dir).toContain('data-testid="education-schools-row"')
    expect(dir).toContain("import('../components/NationwideSchoolsSection')")
    expect(dir).toContain("searchParams.get('schools') === '1'")
    expect(dir).toContain('2,020')
    // Dataset never statically imported into the directory chunk.
    expect(dir).not.toContain("from '../lib/nationwideSchools'")
    // Home Education modal carries the same entry (phone discoverability).
    const home = read(join('pages', 'HomePage.jsx'))
    expect(home).toContain('data-testid="home-education-schools-tile"')
    expect(home).toContain('&schools=1')
  })

  it('embedded section does not sync URL (Directory params stay intact)', () => {
    const section = read(join('components', 'NationwideSchoolsSection.jsx'))
    expect(section).toContain('syncUrl')
    const page = read(join('pages', 'NationwideSchoolsPage.jsx'))
    expect(page).toContain('<NationwideSchoolsSection syncUrl />')
  })

  it('Windows backslash path normalisation (unit case)', () => {
    const win = 'D:\\cherry-directory-main\\src\\pages\\DirectoryPage.jsx'
    expect(normalizeFsPath(win).endsWith('pages/DirectoryPage.jsx')).toBe(true)
    expect(normalizeFsPath(join(srcDir, 'pages', 'DirectoryPage.jsx'))
      .endsWith('pages/DirectoryPage.jsx')).toBe(true)
  })
})

// v9.48 (F) CHANGELOG — current-version pins (roll-forward pattern).
const CHANGES_MY_948 = [
  'နိုင်ငံတစ်ဝန်း ကျောင်းစာရင်းကို ပညာရေး အမျိုးအစားအောက်သို့ ပြောင်းထည့်လိုက်ပြီ — ပညာရေး ကိုဖွင့်ရင် ကျောင်းစာရင်း အတန်းကို ထိပ်ဆုံးမှာ တွေ့မည်၊ ရှာဖွေ စစ်ထုတ်တာတွေ အရင်အတိုင်းပဲ',
  'ဘေးဘား (sidebar)၊ မီနူးနဲ့ Community ထဲက ကျောင်းစာရင်း သီးသန့်လင့်ခ်တွေ ဖြုတ်လိုက်ပြီ',
  'ⓘ ရှင်းလင်းချက် အကွက်က အောက်က ခလုတ်တွေကို ပိတ်မိနေတာ ပြင်ပြီး — အကွက်ပေါ်နေလည်း အောက်က ခလုတ်တွေ နှိပ်လို့ရပြီ၊ အပြင်နှိပ်ရင် အကွက် ပိတ်သွားမည်',
  'Chat မှာ ပို့ရန် ခလုတ်ကို ပိတ်မိနေသော ခလုတ် ပြင်ပြီး',
  'အမျိုးအစားများ တင်မရရင် အကြောင်းပြပြီး ပြန်ကြိုးစားရန် ခလုတ် ပေါ်လာမည် — ဖောင် အသေဖြစ်နေတာ မရှိတော့ပါ',
  'လုပ်ငန်း ပြင်ဆင်တဲ့ ဖောင်မှာ Facebook/Website လိပ်စာ ပုံစံကြောင့် သိမ်းမရဘဲ တိတ်နေတာ ပြင်ပြီး',
  'သတင်း/အစီအစဉ် အသေးစိတ် စာမျက်နှာ ဖွင့်မရဘဲ error တက်နေတာ ပြင်ပြီး',
]
const CHANGES_EN_948 = [
  'Nationwide Schools moved under the Education category — open Education and the schools list is the first row, search and filters unchanged',
  'Removed the standalone schools links from the sidebar, menu and Community',
  'Fixed ⓘ info panels covering the buttons below them — buttons underneath work again and tapping outside closes the panel',
  'Fixed a floating button covering the Chat send button',
  'If categories fail to load, forms now say so and offer a retry instead of going dead',
  'Fixed the edit form silently refusing to save over Facebook/Website address format',
  'Fixed the news/event detail page crashing instead of opening',
]

describe('v9.48 (F) CHANGELOG — 9.48 entry, Header match, zero Admin', () => {
  it('(F) version-changes.json 9.48 entry matches Header.jsx, zero Admin', () => {
    const rootDir = join(srcDir, '..')
    const changes = JSON.parse(readFileSync(join(rootDir, 'version-changes.json'), 'utf8'))
    expect(changes['9.48']).toBeTruthy()
    expect(changes['9.48'].changesMy).toEqual(CHANGES_MY_948)
    expect(changes['9.48'].changesEn).toEqual(CHANGES_EN_948)
    const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'))
    expect(pkg.version).toBe('9.48')
    const header = read(join('components', 'Header.jsx'))
    expect(header).toContain("{ v: '9.48', date: '2026-12-15'")
    for (const item of CHANGES_MY_948) {
      expect(header).toContain(item)
    }
    const entry = header.slice(header.indexOf("{ v: '9.48'"), header.indexOf("{ v: '9.47'"))
    expect(entry).not.toMatch(/Admin/i)
    expect(JSON.stringify(changes['9.48'])).not.toMatch(/Admin/i)
    const lead = header.slice(header.indexOf('v{APP_VERSION}'), header.indexOf("{ v: '9.48'"))
    expect(lead).toContain('2026-12-15')
    expect(header).toContain('LEAD_FALLBACK_MY_948')
    const fallback = header.slice(
      header.indexOf('LEAD_FALLBACK_MY_948 = ['),
      header.indexOf('LEAD_FALLBACK_MY_948 = [') + 4000,
    )
    for (const item of CHANGES_MY_948) {
      expect(fallback).toContain(item)
    }
    const history = header.slice(
      header.indexOf("{ v: '9.48'"),
      header.indexOf('].filter((rel) => rel.v !== APP_VERSION)'),
    )
    expect(history).not.toMatch(/Admin/i)
  })
})
