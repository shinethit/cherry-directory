// v9.47: nationwide private schools (နိုင်ငံတစ်ဝန်း ကျောင်းစာရင်း) —
// pure decode / filter / search logic over the generated datasets.
// Two curricula, each its own dataset module with the same shape:
//   national      အစိုးရသင်ရိုး      (data/nationwideSchools.data.js)
//   international နိုင်ငံတကာသင်ရိုး (second dataset, same shape)
// The dataset modules are imported ONLY here, and this module is
// imported ONLY by the lazy NationwideSchoolsPage, so the data ships
// inside that page's hashed chunk (never in the initial bundle and
// never as a public/*.json the service worker could serve stale).
// Within each curriculum, approved and closed schools live in
// separate arrays and are never mixed: curriculum + tab choose the
// array, filters only narrow within it.

import {
  REGIONS, TOWNSHIPS, LEVELS, GRADES, APPROVED_ROWS, CLOSED_ROWS,
} from '../data/nationwideSchools.data.js'
import {
  REGIONS as IS_REGIONS, TOWNSHIPS as IS_TOWNSHIPS, LEVELS as IS_LEVELS,
  GRADES as IS_GRADES, APPROVED_ROWS as IS_APPROVED_ROWS,
  CLOSED_ROWS as IS_CLOSED_ROWS,
} from '../data/internationalSchools.data.js'
import { myanmarVariants } from './myanmarSearch.js'

export const STATUS_APPROVED = 'ခွင့်ပြု'
export const STATUS_CLOSED = 'ပိတ်သိမ်း'
export const STATUS_CLOSURE_PERMITTED = 'ပိတ်သိမ်းခွင့်ပြု'
export const PAGE_SIZE = 20

// Generic decoder: any generated dataset module with the
// dictionary-encoded shape decodes the same way, so appending the
// international dataset is one import + one registry entry below.
export function decodeDataset({ regions, townships, levels, grades, approvedRows, closedRows,
  curriculum, closedStatus, source }) {
  const decodeRow = (row, status) => ({
    curriculum,
    serial: row[0],
    region: regions[row[1]],
    township: townships[row[2]],
    school_name: row[3],
    level_printed: levels[row[4]],
    grades_printed: grades[row[5]],
    address: row[6],
    note: row[7],
    status,
    source,
  })
  return {
    regions,
    levels,
    approved: approvedRows.map((r) => decodeRow(r, STATUS_APPROVED)),
    closed: closedRows.map((r) => decodeRow(r, closedStatus)),
  }
}

const NATIONAL = decodeDataset({
  regions: REGIONS, townships: TOWNSHIPS, levels: LEVELS, grades: GRADES,
  approvedRows: APPROVED_ROWS, closedRows: CLOSED_ROWS,
  curriculum: 'အစိုးရသင်ရိုး', closedStatus: STATUS_CLOSED,
  source: 'MSSK Facebook post 2026-12-14 (post_id 1723300029474261), 76 photos',
})

const INTERNATIONAL = decodeDataset({
  regions: IS_REGIONS, townships: IS_TOWNSHIPS, levels: IS_LEVELS,
  grades: IS_GRADES, approvedRows: IS_APPROVED_ROWS, closedRows: IS_CLOSED_ROWS,
  curriculum: 'နိုင်ငံတကာသင်ရိုး', closedStatus: STATUS_CLOSURE_PERMITTED,
  source: 'moe.gov.mm https://www.moe.gov.mm/my/node/5357/ (accessed 2026-12-15)',
})

export const CURRICULA = [
  { id: 'national', label: 'အစိုးရသင်ရိုး', dataset: NATIONAL },
  { id: 'international', label: 'နိုင်ငံတကာသင်ရိုး', dataset: INTERNATIONAL },
]

export function curriculumById(id) {
  return CURRICULA.find((c) => c.id === id) || CURRICULA[0]
}

// Back-compat named exports for the national dataset.
export const APPROVED_SCHOOLS = NATIONAL.approved
export const CLOSED_SCHOOLS = NATIONAL.closed
export const SCHOOL_REGIONS = NATIONAL.regions
export const SCHOOL_LEVELS = NATIONAL.levels

// Approved sets are per curriculum; the closed tab is ONE combined
// set: ပိတ်သိမ်း (national, 2) + ပိတ်သိမ်းခွင့်ပြု (international,
// 2) = 4, each row labelled with its printed status + curriculum,
// never in either approved set.
export const CLOSED_ALL = [...NATIONAL.closed, ...INTERNATIONAL.closed]

export function schoolsForTab(tab, curriculum = 'national') {
  if (tab === 'closed') return CLOSED_ALL
  return curriculumById(curriculum).dataset.approved
}

export function regionsForCurriculum(curriculum) {
  return curriculumById(curriculum).dataset.regions
}

export function levelsForCurriculum(curriculum) {
  return curriculumById(curriculum).dataset.levels
}

// Filter options for the current state: per-curriculum values for
// approved; the closed tab offers the union across both closed sets
// (region spellings as printed per source, never normalised).
export function regionsForState(filters) {
  const f = { ...EMPTY_FILTERS, ...filters }
  if (f.tab !== 'closed') return regionsForCurriculum(f.curriculum)
  return [...new Set(CLOSED_ALL.map((s) => s.region))]
}

export function levelsForState(filters) {
  const f = { ...EMPTY_FILTERS, ...filters }
  if (f.tab !== 'closed') return levelsForCurriculum(f.curriculum)
  return [...new Set(CLOSED_ALL.map((s) => s.level_printed))]
}

// Townships that actually occur in the chosen region (within the
// current curriculum + tab, so no empty township is ever offered).
// Source order is preserved — the list is region-grouped already.
export function townshipsForRegion(tab, region, curriculum = 'national') {
  if (!region) return []
  const seen = []
  for (const s of schoolsForTab(tab, curriculum)) {
    if (s.region === region && !seen.includes(s.township)) seen.push(s.township)
  }
  return seen
}

// One query word against one school: name / address / township,
// Myanmar dual-encoding via myanmarVariants (dataset is Unicode, the
// query may be Zawgyi), English case-insensitive.
export function schoolMatchesWord(school, word) {
  const haystacks = [school.school_name, school.address, school.township]
    .map((h) => String(h || '').toLowerCase())
  return myanmarVariants(word).some((variant) => {
    const needle = variant.toLowerCase()
    return haystacks.some((h) => h.includes(needle))
  })
}

// Multi-word search is AND across words (SearchPage precedent).
export function schoolMatchesQuery(school, query) {
  const words = String(query || '').trim().split(/\s+/).filter(Boolean)
  return words.every((w) => schoolMatchesWord(school, w))
}

export const EMPTY_FILTERS = Object.freeze({
  curriculum: 'national', tab: 'approved',
  q: '', region: '', township: '', level: '',
})

// Filter state -> rows. Curriculum + tab choose the array first, so
// a closed school can never appear in either approved set (or the
// reverse), whatever the other filters say.
export function filterSchools(filters) {
  const f = { ...EMPTY_FILTERS, ...filters }
  return schoolsForTab(f.tab, f.curriculum).filter((s) =>
    (!f.region || s.region === f.region) &&
    (!f.township || s.township === f.township) &&
    (!f.level || s.level_printed === f.level) &&
    schoolMatchesQuery(s, f.q))
}

// Changing region resets township (cascade); changing tab or
// curriculum keeps the search but drops region/township/level picks
// that may not exist in the other set. Curriculum change also
// returns to the approved tab.
export function withRegion(filters, region) {
  return { ...filters, region, township: '' }
}

export function withTab(filters, tab) {
  return { ...filters, tab, region: '', township: '', level: '' }
}

export function withCurriculum(filters, curriculum) {
  return { ...filters, curriculum, tab: 'approved', region: '', township: '', level: '' }
}

export function activeFilterCount(filters) {
  const f = { ...EMPTY_FILTERS, ...filters }
  return [f.region, f.township, f.level].filter(Boolean).length
}

// URL query params <-> filter state (shareable, back-safe; the page
// writes with replace:true, DirectoryPage precedent).
export function filtersFromParams(params) {
  const get = (k) => (params && typeof params.get === 'function' ? params.get(k) : params?.[k]) || ''
  return {
    curriculum: get('curr') === 'international' ? 'international' : 'national',
    tab: get('tab') === 'closed' ? 'closed' : 'approved',
    q: get('q'),
    region: get('region'),
    township: get('township'),
    level: get('level'),
  }
}

export function paramsFromFilters(filters) {
  const f = { ...EMPTY_FILTERS, ...filters }
  const params = {}
  if (f.curriculum === 'international') params.curr = 'international'
  if (f.tab === 'closed') params.tab = 'closed'
  if (f.q) params.q = f.q
  if (f.region) params.region = f.region
  if (f.township) params.township = f.township
  if (f.level) params.level = f.level
  return params
}
