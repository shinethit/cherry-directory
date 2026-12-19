// @vitest-environment jsdom
// v9.51: Education merge — real audited fixtures (live read-only
// audit 2026-12-19: 12 approved Education listings, 7 direct +
// 4 Private High School + 1 Driving School). No invented schools.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SCHOOL_GROUPS, OTHER_GROUP, CLOSED_GROUP, groupById, groupIdFromParam, baseFiltersForGroup } from './educationGroups'
import {
  DUPLICATE_LINKS, OTHER_SCHOOLS, DRIVING_LISTING_ID,
  AUDITED_DIRECT_COUNT, AUDITED_PRIVATE_HIGH_COUNT,
  listingIdForSchool, listingPath, filterOtherSchools,
  isPrivateHighCategory, educationPickerRows,
} from './educationMerge'
import { CURRICULA, CLOSED_ALL, filterSchools } from './nationwideSchools'
import { normalizeFsPath } from './desktopLayout'
import NationwideSchoolsSection from '../components/NationwideSchoolsSection'
import OtherSchoolsSection from '../components/OtherSchoolsSection'

vi.mock('../lib/prefetch', () => ({ fetchCategories: vi.fn(async () => []) }))
vi.mock('../lib/supabase', () => ({ supabase: { from: vi.fn() } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: false, isModerator: false, isLoggedIn: false, profile: null }) }))
vi.mock('../contexts/LangContext', () => ({ useLang: () => ({ lang: 'mm' }) }))
afterEach(() => cleanup())
const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(join(srcDir, rel), 'utf8').replace(/\r\n/g, '\n')

// The 12 audited live listing ids, exactly as audited.
const AUDITED_12 = [
  '6811450a-2e10-4bf9-aaef-d00e1b62447c', 'da70e834-c9b5-47a6-b1e5-75ce1df0b582',
  '83cf5f1f-6536-4605-b5ff-e5d9e7dc2bb9', '77aa4509-1c3e-42d2-807b-fbbf4e905c71',
  '3654d89a-6ee3-486d-aefc-5bc1b0827c1b', '5d18bc22-faed-4e20-8c89-e6520d9bee2c',
  '74a06f52-5c20-403a-9227-dd162a733e19', '8fdc4bbe-2c04-4545-8d4c-27404b209e97',
  '5d924e8f-d761-4464-9bcb-c632a2807073', '721de66f-2a18-436b-9f5b-e346ee541e01',
  '5dc9ab15-a570-4848-89ad-94ecc8f56d88', '44da66c4-8bd7-4790-bba3-a57a6269d7a8',
]
const PRIVATE_HIGH = { id: '83df3566-b345-432b-ae54-a5ec289c172b', name: 'Private High School', name_mm: 'ကိုယ်ပိုင် အထက်တန်းကျောင်း', listing_count: 4 }
const DRIVING = { id: 'ee8c8fd9-1cc9-43ed-a9a2-3c8947440feb', name: 'Driving School', name_mm: 'ယာဉ်မောင်း သင်တန်းကျောင်း', listing_count: 1 }
const nat = (serial) => CURRICULA[0].dataset.approved.find((s) => s.serial === serial)
const intl = (serial) => CURRICULA[1].dataset.approved.find((s) => s.serial === serial)

describe('v9.51 merge arithmetic and identity', () => {
  it('counts equal the shown lists: levels 584/204/234/353/12/360, intl 269, colleges 72, other 5, closed 4', () => {
    expect(SCHOOL_GROUPS.map((g) => g.count)).toEqual([584, 204, 234, 353, 12, 360, 269, 72])
    for (const g of [...SCHOOL_GROUPS.filter((x) => x.kind !== 'colleges'), CLOSED_GROUP]) {
      expect(filterSchools(baseFiltersForGroup(g)).length, g.id).toBe(g.count)
    }
    expect(OTHER_GROUP.count).toBe(5)
    expect(OTHER_SCHOOLS.length).toBe(OTHER_GROUP.count)
    expect(filterOtherSchools('').length).toBe(5)
    expect(CLOSED_GROUP.count).toBe(CLOSED_ALL.length)
    expect(groupIdFromParam('other')).toBe('other')
    expect(groupById('other')).toBe(OTHER_GROUP)
  })
  it('every audited listing is accounted exactly once: 6 linked + 5 other + 1 driving', () => {
    const placed = [...DUPLICATE_LINKS.map((d) => d.listingId), ...OTHER_SCHOOLS.map((s) => s.id), DRIVING_LISTING_ID]
    expect(placed.length).toBe(12)
    expect(new Set(placed).size).toBe(12)
    expect(new Set(placed)).toEqual(new Set(AUDITED_12))
    expect(AUDITED_DIRECT_COUNT).toBe(7)
    expect(AUDITED_PRIVATE_HIGH_COUNT).toBe(4)
  })
  it('each duplicate link lands on the verified dataset row (name, level, township)', () => {
    const expected = [
      [nat(1462), 'HOPONG-FUTURE STAR GLOBAL SCHOOL', 'အလယ်တန်း', 'ဟိုပုံး'],
      [nat(1457), 'RCT', 'အလယ်တန်း', 'တောင်ကြီး'],
      [nat(1458), 'Royal Star', 'အလယ်တန်း', 'တောင်ကြီး'],
      [intl(255), 'Kings International School', 'Secondary', 'တောင်ကြီး'],
      [nat(1486), 'Shining Stars-မသွယ်', 'အထက်တန်း (မူဆင့်ပါ)', 'တောင်ကြီး'],
      [nat(1438), 'KJG', 'အထက်တန်း (မူဆင့်ပါ)', 'တောင်ကြီး'],
    ]
    for (const [row, name, level, township] of expected) {
      expect(row.school_name).toBe(name)
      expect(row.level_printed).toBe(level)
      expect(row.township).toBe(township)
      expect(AUDITED_12).toContain(listingIdForSchool(row))
    }
    // မသွယ်(၂) is a separate campus; serials never cross curricula;
    // closed rows never borrow a listing.
    expect(listingIdForSchool(nat(1444))).toBeNull()
    expect(listingIdForSchool(nat(255))).toBeNull()
    expect(CLOSED_ALL.every((s) => listingIdForSchool(s) === null)).toBe(true)
    // Exactly 6 cards in the whole dataset carry a listing link.
    const linked = [...CURRICULA[0].dataset.approved, ...CURRICULA[1].dataset.approved]
      .filter((s) => listingIdForSchool(s))
    expect(linked.length).toBe(6)
    expect(listingPath('x')).toBe('/directory/x')
  })
  it('other schools: the 5 audited names, no guessed level, search works', () => {
    expect(OTHER_SCHOOLS.map((s) => s.name)).toEqual([
      'Aung Pwint School',
      'No. 2 Basic Education Post Primary School (Kalaw)',
      'MBIS - Myanmar British International School',
      'Shwe Pyi Hein Private High School',
      'Wisdom Light Private High School',
    ])
    expect(OTHER_SCHOOLS.every((s) => !('level' in s))).toBe(true)
    expect(filterOtherSchools('MBIS').map((s) => s.city)).toEqual(['Taunggyi'])
    expect(filterOtherSchools('taunggyi').length).toBe(3)
    expect(filterOtherSchools('kalaw').length).toBe(1)
    expect(filterOtherSchools('zzzznope').length).toBe(0)
  })
})

describe('v9.51 future-proofing guard', () => {
  it('audited counts hide both old rows; driving stays', () => {
    const r = educationPickerRows({ directCount: 7, subcategories: [PRIVATE_HIGH, DRIVING] })
    expect(r.showDirect).toBe(false)
    expect(r.visibleSubcategories).toEqual([DRIVING])
  })
  it('a new listing brings its own row back, independently', () => {
    expect(educationPickerRows({ directCount: 8, subcategories: [PRIVATE_HIGH, DRIVING] }).showDirect).toBe(true)
    const grown = { ...PRIVATE_HIGH, listing_count: 5 }
    const r = educationPickerRows({ directCount: 7, subcategories: [grown, DRIVING] })
    expect(r.showDirect).toBe(false)
    expect(r.visibleSubcategories).toEqual([grown, DRIVING])
  })
  it('unknown counts are never hidden; new sub-categories always show; matched by name, not id', () => {
    const unknown = { ...PRIVATE_HIGH, listing_count: null }
    expect(educationPickerRows({ directCount: 7, subcategories: [unknown] }).visibleSubcategories).toEqual([unknown])
    const tuition = { id: 'new-1', name: 'Tuition', name_mm: 'ကျူရှင်', listing_count: 2 }
    expect(educationPickerRows({ directCount: 7, subcategories: [PRIVATE_HIGH, tuition] }).visibleSubcategories).toEqual([tuition])
    expect(isPrivateHighCategory({ id: 'different-id', name: 'Private High School', name_mm: null })).toBe(true)
    expect(isPrivateHighCategory({ id: 'different-id', name: null, name_mm: 'ကိုယ်ပိုင် အထက်တန်းကျောင်း' })).toBe(true)
    expect(isPrivateHighCategory(DRIVING)).toBe(false)
  })
})

describe('v9.51 rendering', () => {
  it('middle list: RCT found once, one card, with the listing button', () => {
    render(<MemoryRouter><NationwideSchoolsSection group={groupById('middle')} lang="mm" /></MemoryRouter>)
    expect(screen.getByText(/ရလဒ် 353/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('ကျောင်းရှာရန်'), { target: { value: 'RCT' } })
    expect(screen.getByText(/ရလဒ် 1 ကျောင်း/)).toBeTruthy()
    expect(document.querySelectorAll('article').length).toBe(1)
    const link = document.querySelector('[data-listing-link]')
    expect(link.getAttribute('href')).toBe('/directory/da70e834-c9b5-47a6-b1e5-75ce1df0b582')
    expect(link.textContent).toContain('လုပ်ငန်းစာမျက်နှာ ကြည့်ရန်')
  })
  it('Shining Stars: both campuses show, only မသွယ် (#1486) carries the listing button', () => {
    render(<MemoryRouter><NationwideSchoolsSection group={groupById('high-primary')} lang="mm" /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('ကျောင်းရှာရန်'), { target: { value: 'Shining Stars' } })
    expect(document.querySelectorAll('article').length).toBe(2)
    const links = document.querySelectorAll('[data-listing-link]')
    expect(links.length).toBe(1)
    expect(links[0].getAttribute('href')).toBe('/directory/3654d89a-6ee3-486d-aefc-5bc1b0827c1b')
  })
  it('international: Kings (ဟော်စန္ဒာ) carries its listing button', () => {
    render(<MemoryRouter><NationwideSchoolsSection group={groupById('international')} lang="mm" /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('ကျောင်းရှာရန်'), { target: { value: 'ဟော်စန္ဒာ' } })
    expect(document.querySelectorAll('article').length).toBe(1)
    expect(document.querySelector('[data-listing-link]').getAttribute('href'))
      .toBe('/directory/77aa4509-1c3e-42d2-807b-fbbf4e905c71')
  })
  it('other schools: 5 real listing cards, search, clear, English labels', () => {
    render(<MemoryRouter><OtherSchoolsSection lang="mm" /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'အခြားကျောင်းများ' })).toBeTruthy()
    expect(document.querySelectorAll('[data-other-school]').length).toBe(5)
    for (const a of document.querySelectorAll('[data-other-school]')) {
      expect(a.getAttribute('href')).toBe(`/directory/${a.getAttribute('data-other-school')}`)
    }
    fireEvent.change(screen.getByLabelText('ကျောင်းရှာရန်'), { target: { value: 'MBIS' } })
    expect(document.querySelectorAll('[data-other-school]').length).toBe(1)
    fireEvent.change(screen.getByLabelText('ကျောင်းရှာရန်'), { target: { value: 'zzzznope' } })
    expect(screen.getByText(/မတွေ့ပါ/)).toBeTruthy()
    fireEvent.click(screen.getByText('အားလုံး ပြန်ရှင်းရန်'))
    expect(document.querySelectorAll('[data-other-school]').length).toBe(5)
    cleanup()
    render(<MemoryRouter><OtherSchoolsSection lang="en" /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Other schools' })).toBeTruthy()
  })
})

describe('v9.51 wiring, Windows, changelog', () => {
  it('picker wiring, lazy chunks intact, no dataset in main, no h-scroll', () => {
    const dir = read(join('pages', 'DirectoryPage.jsx'))
    expect(dir).toContain('[...SCHOOL_GROUPS, OTHER_GROUP, CLOSED_GROUP].map')
    expect(dir).toContain('educationPickerRows({ directCount, subcategories })')
    expect(dir).toContain('hasDirectListings && educationRows.showDirect')
    expect(dir).toContain('educationRows.visibleSubcategories.map')
    expect(dir).toContain("import('../components/OtherSchoolsSection')")
    expect(dir).not.toContain("from '../lib/nationwideSchools'")
    expect(dir).not.toContain("from '../data/")
    const merge = read(join('lib', 'educationMerge.js'))
    expect(merge).not.toContain('nationwideSchools.data')
    expect(merge).not.toContain('internationalSchools.data')
    expect(read(join('components', 'OtherSchoolsSection.jsx'))).not.toContain('overflow-x')
    // Listing detail route the cards point at.
    expect(read('App.jsx')).toContain('path="/directory/:id"')
    // Global search queries real listings only — the datasets are not
    // in it, so a real listing is found there once, never doubled.
    const search = read(join('pages', 'SearchPage.jsx'))
    expect(search).toContain("from('listings')")
    expect(search).not.toContain('nationwideSchools')
    expect(search).not.toContain('educationMerge')
  })
  it('Windows: backslash paths and CRLF sources', () => {
    const win = 'D:\\cherry-directory-main\\src\\lib\\educationMerge.js'
    expect(normalizeFsPath(win).endsWith('lib/educationMerge.js')).toBe(true)
    const winSection = 'D:\\cherry-directory-main\\src\\components\\OtherSchoolsSection.jsx'
    expect(normalizeFsPath(winSection).endsWith('components/OtherSchoolsSection.jsx')).toBe(true)
    const crlf = read(join('lib', 'educationMerge.js')).replace(/\n/g, '\r\n')
    expect(crlf.replace(/\r\n/g, '\n')).toContain('export function educationPickerRows')
  })
  it('9.51 changelog bullets, Header lead + history match, zero Admin', () => {
    const root = join(srcDir, '..')
    const changes = JSON.parse(readFileSync(join(root, 'version-changes.json'), 'utf8'))
    expect(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version).toBe('9.52')
    expect(changes['9.51'].changesMy.length).toBe(5)
    expect(changes['9.51'].changesEn.length).toBe(5)
    const header = read(join('components', 'Header.jsx'))
    expect(header).toContain("{ v: '9.51', date: '2026-12-19'")
    expect(header).toContain('LEAD_FALLBACK_MY_952')
    for (const i of changes['9.51'].changesMy) {
      // 9.52 lead replaced the fallback; the 9.51 history entry remains.
      expect(header.split(i).length - 1).toBe(1)
    }
    expect(JSON.stringify(changes['9.51'])).not.toMatch(/Admin/i)
  })
})
