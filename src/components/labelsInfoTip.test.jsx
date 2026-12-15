// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import InfoTip from './InfoTip'
import { ListingCard, SectionHeader } from './UI'

// User rule 2026-12-14: paired MY-EN labels become ONE line in the
// user's language; small explanation texts live under an ⓘ info icon,
// not inline. These tests pin both halves.
//
// Windows-path rule (9.19/9.25): every filesystem path this file
// compares is normalized (backslashes -> forward slashes) first, and
// a unit case feeds Windows-style paths into the real predicate.

const mockLang = vi.hoisted(() => ({ lang: 'mm' }))
vi.mock('../contexts/LangContext', () => ({
  useLang: () => ({ lang: mockLang.lang, toggleLang: () => {}, t: (k) => k }),
}))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isLoggedIn: false }),
}))
vi.mock('../hooks/useBookmarksDB', () => ({
  useIsBookmarked: () => ({ data: false }),
  useAddBookmark: () => ({ isPending: false, mutate: vi.fn() }),
  useRemoveBookmark: () => ({ isPending: false, mutate: vi.fn() }),
}))
vi.mock('../lib/supabase', () => ({ supabase: {} }))

afterEach(() => cleanup())

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..')
export function normalizePath(p) {
  return p.replace(/\\/g, '/')
}
function readSrc(rel) {
  return readFileSync(join(srcDir, ...normalizePath(rel).split('/')), 'utf8')
}

describe('InfoTip ⓘ', () => {
  it('explanation is hidden until the ⓘ is tapped, then shows; tap again hides', () => {
    render(<InfoTip text="ရှင်းလင်းချက် စာသား" lang="mm" />)
    expect(screen.queryByTestId('info-tip-panel')).toBeNull()
    fireEvent.click(screen.getByTestId('info-tip-btn'))
    expect(screen.getByTestId('info-tip-panel').textContent).toContain('ရှင်းလင်းချက် စာသား')
    fireEvent.click(screen.getByTestId('info-tip-btn'))
    expect(screen.queryByTestId('info-tip-panel')).toBeNull()
  })

  it('aria label follows the language', () => {
    render(<InfoTip text="Explanation" lang="en" />)
    expect(screen.getByTestId('info-tip-btn').getAttribute('aria-label')).toBe('More information')
  })
})

describe('ListingCard single-language name', () => {
  const listing = {
    id: 'l1', name: 'Golden Bowl', name_mm: 'ရွှေပန်းကန်', city: 'Taunggyi',
    rating_avg: 4.5, rating_count: 2, logo_url: null,
    category: { name: 'Restaurant', name_mm: 'စားသောက်ဆိုင်', icon: '🍜' },
  }
  it('MY mode shows only the Myanmar name', () => {
    mockLang.lang = 'mm'
    render(<MemoryRouter><ListingCard listing={listing} bookmarked={false} /></MemoryRouter>)
    expect(screen.getByText('ရွှေပန်းကန်')).toBeTruthy()
    expect(screen.queryByText('Golden Bowl')).toBeNull()
    expect(screen.queryByText('Restaurant')).toBeNull()
  })
  it('EN mode shows only the English name', () => {
    mockLang.lang = 'en'
    render(<MemoryRouter><ListingCard listing={listing} bookmarked={false} /></MemoryRouter>)
    expect(screen.getByText('Golden Bowl')).toBeTruthy()
    expect(screen.queryByText('ရွှေပန်းကန်')).toBeNull()
    expect(screen.queryByText('စားသောက်ဆိုင်')).toBeNull()
  })
})

describe('SectionHeader subtitle under ⓘ', () => {
  it('subtitle text is not inline; it appears after tapping ⓘ', () => {
    mockLang.lang = 'mm'
    render(<SectionHeader title="အမျိုးအစားများ" subtitle="ရှင်းလင်းချက်" />)
    expect(screen.queryByText('ရှင်းလင်းချက်')).toBeNull()
    fireEvent.click(screen.getByTestId('info-tip-btn'))
    expect(screen.getByText('ရှင်းလင်းချက်')).toBeTruthy()
  })
})

describe('paired-label source guards', () => {
  it('HomePage has no English subtitle under a Myanmar section title', () => {
    const home = readSrc('pages/HomePage.jsx')
    for (const paired of ['subtitle="Category"', 'subtitle="Favorites"',
      'subtitle="Highlighted businesses"', 'subtitle="News & Events"',
      'subtitle="Upcoming Events"']) {
      expect(home).not.toContain(paired)
    }
  })
  it('Home guide list has no paired MY-EN parentheses', () => {
    const home = readSrc('pages/HomePage.jsx')
    expect(home).not.toContain('Chat (နာမည်ပေးပြီး ပြော)')
    expect(home).not.toContain('သိမ်းဆည်း (Saved)')
    expect(home).toContain('နာမည်ပေးပြီး စကားပြောနိုင်')
    expect(home).toContain('နှစ်သက်ရာ သိမ်းဆည်းနိုင်')
  })
  it('DirectoryPage category rows have no other-language small line', () => {
    const dir = readSrc('pages/DirectoryPage.jsx')
    expect(dir).not.toContain("lang === 'mm' ? cat.name : cat.name_mm")
    expect(dir).not.toContain("lang === 'mm' ? sub.name : sub.name_mm")
  })
  it('AdminPage preset labels are not paired MY (EN)', () => {
    const admin = readSrc('pages/AdminPage.jsx')
    expect(admin).not.toContain('(Market Prices)')
    expect(admin).not.toContain('(Submit Listing)')
    expect(admin).not.toContain('(Fuel Stations)')
    expect(admin).not.toContain('(Custom URL)')
  })
  it('LangContext paired slash labels are single-language', () => {
    const lang = readSrc('contexts/LangContext.jsx')
    expect(lang).not.toContain('Ward / ရပ်ကွက်')
    expect(lang).not.toContain('Logo / ပုံ')
    expect(lang).not.toContain('နာမည် (မြန်မာ/English)')
  })
  it('path normalization works on Windows-style paths', () => {
    expect(normalizePath('D:\\cherry-directory-main\\src\\pages\\HomePage.jsx'))
      .toBe('D:/cherry-directory-main/src/pages/HomePage.jsx')
    expect(normalizePath('/home/user/src/pages/HomePage.jsx'))
      .toBe('/home/user/src/pages/HomePage.jsx')
  })
})
