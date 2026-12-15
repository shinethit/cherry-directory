// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  shellVariantForPath,
  hasGenericRightRail,
  isChatPath,
  normalizeFsPath,
} from './desktopLayout'
import { DesktopShell, LeftRailSlot, RightRailSlot, GenericRightRail } from '../components/DesktopRails'
import { validPoints } from '../components/ResultsMap'

// v9.46 big-screen columns: breakpoint/layout structure guards.
// Phone (<768) must stay exactly as today; 768-1023 left rail +
// centre; >=1024 right rail on three-column routes. Single-slot:
// a moved section exists in the DOM exactly once at any width.

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(join(srcDir, rel), 'utf8')

const { mockFetchCategories, mockFrom } = vi.hoisted(() => ({
  mockFetchCategories: vi.fn(),
  mockFrom: vi.fn(),
}))
vi.mock('../lib/prefetch', () => ({ fetchCategories: mockFetchCategories }))
vi.mock('../lib/supabase', () => ({ supabase: { from: mockFrom } }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isAdmin: false, isModerator: false, isLoggedIn: false, profile: null }),
}))
vi.mock('../contexts/LangContext', () => ({ useLang: () => ({ lang: 'mm' }) }))

let viewportWidth = 390
function installMatchMedia() {
  window.matchMedia = (query) => {
    const m = /min-width:\s*(\d+)px/.exec(query)
    return {
      matches: m ? viewportWidth >= Number(m[1]) : false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }
  }
}

function chainResolving(data) {
  const b = {
    select() { return b },
    eq() { return b },
    gte() { return b },
    order() { return b },
    limit() { return b },
    then(resolve) { resolve({ data, error: null }) },
  }
  return b
}

function renderShell({ variant = 'three', genericRight = false, chat = false, children }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <MemoryRouter initialEntries={['/']}>
      <QueryClientProvider client={client}>
        <DesktopShell variant={variant} genericRight={genericRight} chat={chat}>
          {children}
        </DesktopShell>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  mockFetchCategories.mockReset()
  mockFetchCategories.mockResolvedValue([
    { id: 'c1', name: 'Food', name_mm: 'စားသောက်ဆိုင်', icon: '🍜', listing_count: 342 },
    { id: 'c2', name: 'Hotels', name_mm: 'ဟိုတယ်', icon: '🏨', listing_count: null },
  ])
  mockFrom.mockReset()
  mockFrom.mockImplementation((table) =>
    chainResolving(
      table === 'posts'
        ? [{ id: 'e1', title: 'Event One', title_mm: 'ပွဲ တစ်', event_start: '2026-12-20T09:00:00Z', event_location: 'Taunggyi' }]
        : [{ id: 'l1', name: 'Shop One', name_mm: 'ဆိုင် တစ်', category: { icon: '🍜' } }],
    ),
  )
  viewportWidth = 390
  installMatchMedia()
})
afterEach(() => cleanup())

describe('v9.46 route -> shell variant', () => {
  it('three-column routes: home/directory/search/detail/calendar/feed', () => {
    for (const p of ['/', '/directory', '/search', '/calendar', '/community', '/news', '/jobs', '/lost-found', '/notices', '/directory/abc', '/news/abc', '/lost-found/abc']) {
      expect(shellVariantForPath(p), p).toBe('three')
    }
  })
  it('capped centre, no right rail: forms/chat/profile/info/edit/menu', () => {
    for (const p of ['/submit', '/chat', '/profile', '/about', '/help', '/login', '/directory/abc/edit', '/directory/abc/menu', '/news/create', '/news/edit/abc', '/events/create', '/saved', '/emergency', '/prices']) {
      expect(shellVariantForPath(p), p).toBe('two')
    }
  })
  it('admin gets the wide centre', () => {
    expect(shellVariantForPath('/admin')).toBe('wide')
    expect(shellVariantForPath('/admin/categories')).toBe('wide')
  })
  it('generic right rail only on feed routes', () => {
    expect(hasGenericRightRail('/news')).toBe(true)
    expect(hasGenericRightRail('/lost-found/abc')).toBe(true)
    expect(hasGenericRightRail('/')).toBe(false)
    expect(hasGenericRightRail('/news/create')).toBe(false)
    expect(isChatPath('/chat')).toBe(true)
    expect(isChatPath('/')).toBe(false)
  })
})

describe('v9.46 Windows path normalisation (backslash unit case)', () => {
  it('a Windows backslash path matches a forward-slash suffix only after normalising', () => {
    const win = 'D:\\cherry-directory\\src\\components\\Header.jsx'
    expect(win.endsWith('components/Header.jsx')).toBe(false)
    expect(normalizeFsPath(win).endsWith('components/Header.jsx')).toBe(true)
    expect(normalizeFsPath('src\\pages\\HomePage.jsx')).toBe('src/pages/HomePage.jsx')
    expect(normalizeFsPath(join(srcDir, 'components', 'Header.jsx')).endsWith('components/Header.jsx')).toBe(true)
  })
})

describe('v9.46 shell CSS contract (index.css)', () => {
  const css = read('index.css')
  it('tablet 220 + centre max 760; desktop 240/680/320; wide rails 260/700/340', () => {
    expect(css).toContain('grid-template-columns: 220px minmax(0, 760px)')
    expect(css).toContain('grid-template-columns: 240px minmax(0, 680px) 320px')
    expect(css).toContain('grid-template-columns: 260px minmax(0, 700px) 340px')
    expect(css).toContain('max-width: 1320px')
    // >=1440 container widens so centre is really 700 (260+700+340+48+40)
    expect(css).toContain('max-width: 1388px')
    expect(260 + 700 + 340 + 2 * 24 + 2 * 20).toBe(1388)
    expect(240 + 680 + 320 + 2 * 20 + 2 * 20).toBe(1320)
  })
  it('sticky rails below the fixed header, own scroll, one page scroll', () => {
    expect(css).toContain('top: calc(var(--header-h) + 16px)')
    expect(css).toContain('max-height: calc(100dvh - var(--header-h) - 32px)')
  })
  it('overflow-x: clip contract untouched, no root overflow added', () => {
    expect(css).toContain('overflow-x: clip')
    expect(css).not.toMatch(/html[^{]*\{[^}]*overflow-x:\s*hidden/)
    expect(css).not.toMatch(/body[^{]*\{[^}]*overflow:\s*hidden/)
  })
  it('--nav-h re-derives to 0 at >=768 (chat composer/FAB offsets)', () => {
    const media = css.slice(css.indexOf('@media (min-width: 768px)'))
    expect(media).toContain(':root { --nav-h: 0px; }')
    expect(css).toContain('--nav-h: 5rem')
    const chat = read('pages/ChatPage.jsx')
    expect(chat).toContain("bottom: 'calc(var(--nav-h) + env(safe-area-inset-bottom))'")
    expect(chat).toContain('h-[calc(100dvh-var(--header-h)-var(--nav-h)-env(safe-area-inset-bottom))]')
    // Shell top padding removed for chat >=768 so composer is not
    // pushed below the fold; light-mode nav paint reset for rails.
    expect(css).toContain('.shell946[data-chat="true"] { padding-top: 0; }')
    expect(css).toContain('html:not(.dark) nav.rail946')
  })
})

describe('v9.46 phone chrome unchanged, hidden >=768', () => {
  it('BottomNav bar + both FABs carry md:hidden, offsets unchanged', () => {
    const nav = read('components/BottomNav.jsx')
    expect((nav.match(/md:hidden/g) || []).length).toBe(3)
    expect((nav.match(/bottom: 'calc\(var\(--nav-h\) \+ env\(safe-area-inset-bottom\) \+ 12px\)'/g) || []).length).toBe(2)
    expect(nav).toContain('sticky bottom-0 z-40 md:hidden')
  })
  it('header container-capped >=768, centre search pill >=1024 routes /search', () => {
    const header = read('components/Header.jsx')
    expect(header).toContain('md:max-w-[1320px] min-[1440px]:max-w-[1388px] md:mx-auto md:px-5')
    expect(header).toContain('hidden lg:flex flex-1 max-w-[480px]')
    expect(header).toContain('flex lg:hidden items-center justify-center')
  })
  it('App shell keeps phone main classes and route variant wiring', () => {
    const app = read('App.jsx')
    expect(app).toContain('shellVariantForPath(pathname)')
    expect(app).toContain('hasGenericRightRail(pathname)')
    const rails = read('components/DesktopRails.jsx')
    expect(rails).toContain("pb-32 ${chat ? 'md:pb-0' : 'md:pb-10'}")
    expect(rails).toContain('hidden md:block')
    expect(rails).toContain('hidden lg:block')
  })
})

describe('v9.46 single-slot rendering (no duplicate mount in DOM)', () => {
  it('phone 390: right-rail section stays inline in main, exactly once', async () => {
    viewportWidth = 390
    installMatchMedia()
    const { container } = renderShell({
      children: (
        <RightRailSlot>
          <p data-testid="probe">upcoming section</p>
        </RightRailSlot>
      ),
    })
    const probes = container.querySelectorAll('[data-testid="probe"]')
    expect(probes.length).toBe(1)
    expect(probes[0].closest('main')).not.toBeNull()
    expect(probes[0].closest('aside')).toBeNull()
    // Hidden phone rail must not fetch categories.
    expect(mockFetchCategories).not.toHaveBeenCalled()
  })

  it('desktop 1440: section portals into aside, exactly once; categories with counts', async () => {
    viewportWidth = 1440
    installMatchMedia()
    const { container } = renderShell({
      children: (
        <RightRailSlot>
          <p data-testid="probe">upcoming section</p>
        </RightRailSlot>
      ),
    })
    await waitFor(() => {
      const probe = container.querySelector('[data-testid="probe"]')
      expect(probe.closest('aside')).not.toBeNull()
    })
    expect(container.querySelectorAll('[data-testid="probe"]').length).toBe(1)
    // Left rail: nav destinations + submit + categories with counts.
    expect(screen.getByText('ပင်မ')).toBeTruthy()
    expect(screen.getByText('သိမ်းထားသော')).toBeTruthy()
    expect(screen.getByText('လုပ်ငန်း တင်မည်')).toBeTruthy()
    await waitFor(() => expect(screen.getByText('342')).toBeTruthy())
    expect(screen.getByText('စားသောက်ဆိုင်')).toBeTruthy()
    // Null count renders the dash, never a fake 0 (S17).
    expect(screen.getByText('–')).toBeTruthy()
  })

  it('tablet 768: left-rail filter slot portals into nav, exactly once; no right rail content', async () => {
    viewportWidth = 768
    installMatchMedia()
    const { container } = renderShell({
      children: (
        <>
          <LeftRailSlot>
            <p data-testid="filter-probe">filters</p>
          </LeftRailSlot>
          <RightRailSlot>
            <p data-testid="right-probe">right section</p>
          </RightRailSlot>
        </>
      ),
    })
    await waitFor(() => {
      const probe = container.querySelector('[data-testid="filter-probe"]')
      expect(probe.closest('nav')).not.toBeNull()
    })
    expect(container.querySelectorAll('[data-testid="filter-probe"]').length).toBe(1)
    // Right section still inline in centre at tablet width.
    const right = container.querySelector('[data-testid="right-probe"]')
    expect(right.closest('main')).not.toBeNull()
    expect(container.querySelectorAll('[data-testid="right-probe"]').length).toBe(1)
  })

  it('railOnly content renders nothing on phone, once on desktop', async () => {
    viewportWidth = 390
    installMatchMedia()
    const phone = renderShell({
      children: (
        <RightRailSlot railOnly>
          <p data-testid="rail-only">desktop card</p>
        </RightRailSlot>
      ),
    })
    expect(phone.container.querySelectorAll('[data-testid="rail-only"]').length).toBe(0)
    cleanup()
    viewportWidth = 1024
    installMatchMedia()
    const desk = renderShell({
      children: (
        <RightRailSlot railOnly>
          <p data-testid="rail-only">desktop card</p>
        </RightRailSlot>
      ),
    })
    await waitFor(() =>
      expect(desk.container.querySelectorAll('[data-testid="rail-only"]').length).toBe(1),
    )
    expect(desk.container.querySelector('[data-testid="rail-only"]').closest('aside')).not.toBeNull()
  })
})

describe('v9.46 shared data, no duplicate fetch', () => {
  it('generic rail + Home share events/featured query keys; categories key shared', () => {
    const rails = read('components/DesktopRails.jsx')
    const home = read('pages/HomePage.jsx')
    const directory = read('pages/DirectoryPage.jsx')
    for (const key of ["['home', 'events']", "['home', 'featured']"]) {
      expect(rails).toContain(`queryKey: ${key}`)
      expect(home).toContain(`queryKey: ${key}`)
    }
    expect(rails).toContain("queryKey: ['categories']")
    expect(home).toContain("queryKey: ['categories']")
    expect(directory).toContain("queryKey: ['categories']")
    // Rail queries gated by viewport so phone never fetches for a hidden rail.
    expect(rails).toContain('enabled: wide')
    expect(rails).toContain('enabled: tablet')
  })

  it('generic rail fetches nothing below 1024 and renders cards at desktop', async () => {
    viewportWidth = 390
    installMatchMedia()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <GenericRightRail />
        </QueryClientProvider>
      </MemoryRouter>,
    )
    expect(mockFrom).not.toHaveBeenCalled()
    cleanup()
    viewportWidth = 1280
    installMatchMedia()
    const client2 = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <MemoryRouter>
        <QueryClientProvider client={client2}>
          <GenericRightRail />
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByText('ပွဲ တစ်')).toBeTruthy())
    expect(screen.getByText('ဆိုင် တစ်')).toBeTruthy()
    expect(screen.getByText('အရေးပေါ် နံပါတ်များ')).toBeTruthy()
  })
})

describe('v9.46 page slot wiring', () => {
  it('calendar selected-day + upcoming inside the right slot, grid stays centre', () => {
    const cal = read('pages/CalendarPage.jsx')
    const slotAt = cal.indexOf('<RightRailSlot')
    const upcomingAt = cal.indexOf('Upcoming events', slotAt)
    const closeAt = cal.indexOf('</RightRailSlot>')
    const gridAt = cal.indexOf('Month grid')
    expect(gridAt).toBeGreaterThan(-1)
    expect(slotAt).toBeGreaterThan(gridAt)
    // Selected-day block is the first child inside the slot.
    expect(cal.slice(slotAt, slotAt + 200)).toContain('px-4 mt-5 lg:px-0 lg:mt-0')
    expect(upcomingAt).toBeGreaterThan(slotAt)
    expect(closeAt).toBeGreaterThan(upcomingAt)
    expect(cal).toContain('lg:px-0 lg:mt-0')
  })
  it('detail cover aspect >=1024 and contact slot order classes', () => {
    const detail = read('pages/ListingDetailPage.jsx')
    expect(detail).toContain('h-52 lg:h-auto lg:aspect-[16/8]')
    expect(detail).toContain('grid grid-cols-2 lg:grid-cols-1 gap-2 lg:order-1')
    expect(detail).toContain('lg:order-2 empty:hidden')
    expect(detail).toContain('lg:order-3')
    expect(detail).toContain('lg:order-4')
  })
  it('directory filters left, map right; search tabs left', () => {
    const directory = read('pages/DirectoryPage.jsx')
    expect(directory).toContain('<LeftRailSlot>')
    expect(directory).toContain('<ResultsMap points={listings} />')
    expect(directory).toContain('md:flex-col md:items-stretch')
    const search = read('pages/SearchPage.jsx')
    expect(search).toContain('<LeftRailSlot>')
    expect(search).toContain('<RightRailSlot railOnly>')
  })
  it('home upcoming slot + rail-only featured/emergency from existing data', () => {
    const home = read('pages/HomePage.jsx')
    expect(home).toContain('<RightRailSlot>')
    expect(home).toContain('<FeaturedRailCard items={featured} />')
    expect(home).toContain('<EmergencyRailCard />')
  })
  it('leaflet maps invalidateSize on container resize', () => {
    for (const rel of ['components/MapEmbed.jsx', 'components/ResultsMap.jsx']) {
      const src = read(rel)
      expect(src).toContain('ResizeObserver')
      expect(src).toContain('invalidateSize()')
    }
  })
  it('results map keeps only finite non-zero coordinates', () => {
    expect(validPoints([
      { id: 1, latitude: '20.78', longitude: '97.03' },
      { id: 2, latitude: null, longitude: 97 },
      { id: 3, latitude: 0, longitude: 0 },
      { id: 4, latitude: 'x', longitude: 'y' },
    ]).map((p) => p.id)).toEqual([1])
    expect(validPoints(null)).toEqual([])
  })
  it('no AdSense / ad slots anywhere in the new layout code', () => {
    for (const rel of ['components/DesktopRails.jsx', 'components/ResultsMap.jsx', 'lib/desktopLayout.js']) {
      expect(read(rel).toLowerCase()).not.toContain('adsense')
      expect(read(rel).toLowerCase()).not.toContain('ad-slot')
    }
  })
})

// v9.46 (F) CHANGELOG — current-version pins (moved here from
// CalendarPage945.test.jsx (F) by the roll-forward pattern): the
// 9.46 entry in version-changes.json matches the Header.jsx history
// entry (Burmese), zero Admin, the offline fallback leads with the
// same items, the modal lead date is current, and the whole public
// history carries no Admin wording.
const CHANGES_MY_946 = [
  'Tablet မှာ ကော်လံ နှစ်ခု၊ Computer မျက်နှာပြင်ကြီးမှာ ကော်လံ သုံးခု ဖြစ်သွားပြီ — ဘယ်ဘက်တွင် မီနူးနှင့် အမျိုးအစားများ၊ အလယ်တွင် အကြောင်းအရာ၊ Computer မှာ ညာဘက်တွင် နောက်ထပ် အချက်အလက်များ',
  'ဖုန်းမျက်နှာပြင်မှာ ကော်လံပုံစံ မပြောင်းပါ — ယခင်အတိုင်း တစ်ကော်လံ ဖြစ်မည်',
  'လုပ်ငန်းအသေးစိတ် စာမျက်နှာမှာ ဆက်သွယ်ရန် ခလုတ်များ၊ ဖွင့်ချိန်နှင့် မြေပုံ ညာဘက်မှာ အမြဲ ပေါ်နေမည်',
  'ပြက္ခဒိန်မှာ ရွေးထားသောရက်၏ ပွဲများနှင့် လာမည့် ပွဲများ ညာဘက်မှာ ပေါ်မည်',
  'Computer မှာ အပေါ်ဘားတွင် ရှာဖွေရန် နေရာ ပါလာပြီ',
  'ခေါင်းစဉ်နှင့် အမည်များကို ရွေးထားသော ဘာသာစကား တစ်မျိုးတည်းဖြင့် တစ်ကြောင်းတည်း ပြမည်',
  'ရှင်းလင်းချက် အသေးများကို ⓘ ခလုတ်အောက်တွင် စုထားပြီ — နှိပ်ဖတ်နိုင်ပြီး မျက်နှာပြင် ပိုရှင်းလာမည်',
]
const CHANGES_EN_946 = [
  'On tablet screens the app now uses two columns, and on computer screens three columns — menu and categories on the left, content in the middle, extra information on the right on computer',
  'The phone layout is unchanged — still a single column as before',
  'On a business page, the contact buttons, opening hours and map stay visible on the right',
  'On the calendar, the selected day and upcoming events appear on the right',
  'On computer screens there is now a search box in the top bar',
  'Headings and names now show on one line in the language you chose',
  'Small explanations are collected under the ⓘ button — tap to read them, screens are cleaner',
]

describe('v9.46 (F) CHANGELOG — 9.46 entry, Header match, zero Admin', () => {
  it('(F) version-changes.json 9.46 entry matches the Header.jsx 9.46 entry, zero Admin', () => {
    const rootDir = join(srcDir, '..')
    const changes = JSON.parse(readFileSync(join(rootDir, 'version-changes.json'), 'utf8'))
    expect(changes['9.46']).toBeTruthy()
    expect(changes['9.46'].changesMy).toEqual(CHANGES_MY_946)
    expect(changes['9.46'].changesEn).toEqual(CHANGES_EN_946)
    const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'))
    expect(pkg.version).toBe('9.46')
    const header = read('components/Header.jsx')
    expect(header).toContain("{ v: '9.46', date: '2026-12-14'")
    for (const item of CHANGES_MY_946) {
      expect(header).toContain(item)
    }
    const entry = header.slice(header.indexOf("{ v: '9.46'"), header.indexOf("{ v: '9.45'"))
    expect(entry).not.toMatch(/Admin/i)
    expect(JSON.stringify(changes['9.46'])).not.toMatch(/Admin/i)
    const lead = header.slice(header.indexOf('v{APP_VERSION}'), header.indexOf("{ v: '9.46'"))
    expect(lead).toContain('2026-12-14')
    expect(header).toContain('LEAD_FALLBACK_MY_946')
    const fallback = header.slice(header.indexOf('LEAD_FALLBACK_MY_946 = ['), header.indexOf('LEAD_FALLBACK_MY_946 = [') + 2500)
    for (const item of CHANGES_MY_946) {
      expect(fallback).toContain(item)
    }
    const history = header.slice(header.indexOf("{ v: '9.46'"), header.indexOf('].filter((rel) => rel.v !== APP_VERSION)'))
    expect(history).not.toMatch(/Admin/i)
  })
})
