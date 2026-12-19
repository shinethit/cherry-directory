// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SCHOOL_GROUPS, CLOSED_GROUP, groupById, groupIdFromParam, baseFiltersForGroup } from './educationGroups'
import { APPROVED_SCHOOLS, CURRICULA, CLOSED_ALL, filterSchools } from './nationwideSchools'
import { PRIVATE_COLLEGES } from '../data/privateColleges'
import { filterPrivateColleges, collegeTownships } from './privateColleges'
import { normalizeFsPath } from './desktopLayout'
import NationwideSchoolsSection from '../components/NationwideSchoolsSection'
import PrivateCollegesSection from '../components/PrivateCollegesSection'

vi.mock('../lib/prefetch', () => ({ fetchCategories: vi.fn(async () => []) }))
vi.mock('../lib/supabase', () => ({ supabase: { from: vi.fn() } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: false, isModerator: false, isLoggedIn: false, profile: null }) }))
vi.mock('../contexts/LangContext', () => ({ useLang: () => ({ lang: 'mm' }) }))
afterEach(() => cleanup())
const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(join(srcDir, rel), 'utf8').replace(/\r\n/g, '\n')

describe('v9.50 education groups arithmetic', () => {
  it('level counts are the dataset counts and sum to 1,747; intl 269; colleges 72; closed 4', () => {
    const levels = SCHOOL_GROUPS.filter((g) => g.kind === 'level')
    for (const g of levels) {
      expect(APPROVED_SCHOOLS.filter((s) => s.level_printed === g.level).length, g.id).toBe(g.count)
      expect(g.mm).toBe(g.level)
    }
    expect(levels.reduce((a, g) => a + g.count, 0)).toBe(1747)
    expect(new Set(levels.map((g) => g.level))).toEqual(new Set(APPROVED_SCHOOLS.map((s) => s.level_printed)))
    expect(groupById('international').count).toBe(CURRICULA[1].dataset.approved.length)
    expect(groupById('international').count).toBe(269)
    expect(groupById('colleges').count).toBe(PRIVATE_COLLEGES.length)
    expect(PRIVATE_COLLEGES.length).toBe(72)
    expect(PRIVATE_COLLEGES.map((c) => c.serial)).toEqual(Array.from({ length: 72 }, (_, i) => i + 1))
    expect(CLOSED_GROUP.count).toBe(CLOSED_ALL.length)
  })
  it('each group list returns ONLY its own set; closed never mixed', () => {
    for (const g of [...SCHOOL_GROUPS.filter((x) => x.kind !== 'colleges'), CLOSED_GROUP]) {
      const rows = filterSchools(baseFiltersForGroup(g))
      expect(rows.length, g.id).toBe(g.count)
      if (g.kind === 'level') expect(rows.every((s) => s.level_printed === g.level && s.status === 'ခွင့်ပြု')).toBe(true)
      if (g.kind === 'international') expect(rows.every((s) => s.curriculum === 'နိုင်ငံတကာသင်ရိုး' && s.status === 'ခွင့်ပြု')).toBe(true)
      if (g.kind === 'closed') expect(rows.every((s) => s.status !== 'ခွင့်ပြု')).toBe(true)
    }
    // search inside a level cannot escape it
    const g = groupById('primary')
    const rows = filterSchools({ ...baseFiltersForGroup(g), q: 'PSM' })
    expect(rows.every((s) => s.level_printed === 'မူလတန်း')).toBe(true)
  })
  it('URL states: every id round-trips; old 1 and junk map to picker', () => {
    for (const g of [...SCHOOL_GROUPS, CLOSED_GROUP]) expect(groupIdFromParam(g.id)).toBe(g.id)
    expect(groupIdFromParam('1')).toBeNull()
    expect(groupIdFromParam('junk')).toBeNull()
    expect(groupIdFromParam(null)).toBeNull()
  })
  it('colleges search + township dropdown data', () => {
    expect(filterPrivateColleges(PRIVATE_COLLEGES, 'GUSTO', '').map((c) => c.serial)).toEqual([1])
    const ts = collegeTownships(PRIVATE_COLLEGES)
    expect(ts.length).toBeGreaterThan(5)
    expect(filterPrivateColleges(PRIVATE_COLLEGES, '', ts[0].township).length).toBe(ts[0].count)
    expect(PRIVATE_COLLEGES.every((c) => c.period.includes('အထိ'))).toBe(true)
  })
})

describe('v9.50 rendering and wiring', () => {
  it('level section: locked title, no tabs, search works, clear keeps lock', () => {
    render(<MemoryRouter><NationwideSchoolsSection group={groupById('primary')} lang="mm" /></MemoryRouter>)
    expect(screen.getByRole('heading',{level:1,name:'မူလတန်း'})).toBeTruthy()
    expect(screen.getByText(/ရလဒ် 360/)).toBeTruthy()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(document.getElementById('nw-level')).toBeNull()
    fireEvent.change(screen.getByLabelText('ကျောင်းရှာရန်'), { target: { value: 'zzzznope' } })
    expect(screen.getByText(/မတွေ့ပါ/)).toBeTruthy()
    fireEvent.click(screen.getAllByText('အားလုံး ပြန်ရှင်းရန်')[0])
    expect(screen.getByText(/ရလဒ် 360/)).toBeTruthy()
  })
  it('colleges section renders 72, full period, source; township is a dropdown', () => {
    render(<PrivateCollegesSection />)
    expect(document.querySelectorAll('[data-college-row]').length).toBe(72)
    expect(screen.getByText(/ရလဒ် 72/)).toBeTruthy()
    expect(document.getElementById('colleges-township').tagName).toBe('SELECT')
    expect(screen.getByText(/moe\.gov\.mm\/my\/node\/5354/)).toBeTruthy()
  })
  it('picker rows, back, lazy chunks, no dataset in main, no h-scroll', () => {
    const dir = read(join('pages', 'DirectoryPage.jsx'))
    expect(dir).toContain('[...SCHOOL_GROUPS, OTHER_GROUP, CLOSED_GROUP].map')
    expect(dir).toContain("import('../components/PrivateCollegesSection')")
    expect(dir).toContain('setSchoolsOpen(null)')
    expect(dir).not.toContain("from '../data/privateColleges'")
    expect(dir).not.toContain("from '../lib/nationwideSchools'")
    expect(read(join('components', 'PrivateCollegesSection.jsx'))).not.toContain('overflow-x')
    expect(read(join('components', 'NationwideSchoolsSection.jsx'))).not.toContain('overflow-x-auto')
    const home = read(join('pages', 'HomePage.jsx'))
    expect(home).toContain('home-education-schools-tile')
    expect(home).not.toContain('&schools=1')
  })
  it('Windows backslash path normalisation', () => {
    const win = 'D:\\cherry-directory-main\\src\\lib\\educationGroups.js'
    expect(normalizeFsPath(win).endsWith('lib/educationGroups.js')).toBe(true)
  })
  it('9.50 changelog bullets, Header match, zero Admin', () => {
    const root = join(srcDir, '..')
    const changes = JSON.parse(readFileSync(join(root, 'version-changes.json'), 'utf8'))
    expect(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version).toBe('9.52')
    expect(changes['9.50'].changesMy.length).toBe(5)
    expect(changes['9.50'].changesEn.length).toBe(5)
    const header = read(join('components', 'Header.jsx'))
    expect(header).toContain("{ v: '9.50', date: '2026-12-19'")
    for (const i of changes['9.50'].changesMy) expect(header).toContain(i)
    expect(JSON.stringify(changes['9.50'])).not.toMatch(/Admin/i)
  })
})
