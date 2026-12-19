// @vitest-environment jsdom
// v9.52: audited reclassification — plan integrity, CAS writes,
// idempotent category creation, undo, preview counts, Windows.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PLAN_952, PLAN_952_META, NEW_CATEGORIES_952, EXCLUDED_952_IDS } from './reclassification952Plan'
import { classifyPlan, matchNewCategory, ensureNewCategories, writeCategoryMoves, applyRows, undoRows, fetchReclassificationPreview } from './reclassification952'
import { normalizeFsPath } from './desktopLayout'

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(join(srcDir, rel), 'utf8').replace(/\r\n/g, '\n')

// Stateful fake Supabase: PATCH/POST really mutate, CAS filters honoured.
function makeClient({ listings = [], categories = [] } = {}) {
  const state = { listings: listings.map((l) => ({ ...l })), categories: categories.map((c) => ({ ...c })), writes: 0, inserts: 0 }
  let seq = 0
  const client = { state, from(table) {
    const q = { table, filters: {}, inIds: null, op: 'select', payload: null }
    const b = {
      select() { return b },
      eq(k, v) { q.filters[k] = v; return b },
      in(k, v) { q.inIds = v; return b },
      update(p) { q.op = 'update'; q.payload = p; return b },
      insert(p) { q.op = 'insert'; q.payload = p; return b },
      then(resolve, reject) {
        try {
          let data
          if (q.op === 'insert') {
            state.inserts++
            const row = { id: `new-cat-${++seq}`, ...q.payload }
            state.categories.push(row); data = [row]
          } else if (q.op === 'update') {
            state.writes++
            const hit = state.listings.filter((l) => l.id === q.filters.id && l.category_id === q.filters.category_id)
            hit.forEach((l) => Object.assign(l, q.payload))
            data = hit.map((l) => ({ id: l.id, category_id: l.category_id }))
          } else if (table === 'categories') data = state.categories.filter((c) => !q.filters.type || c.type === q.filters.type)
          else data = state.listings.filter((l) => !q.inIds || q.inIds.includes(l.id))
          return Promise.resolve({ data, error: null }).then(resolve, reject)
        } catch (e) { return Promise.reject(e).then(resolve, reject) }
      },
    }
    return b
  } }
  return client
}
const CATS = [
  { id: 'gen', parent_id: 'con', name: 'General', name_mm: 'အထွေထွေ', type: 'directory', is_active: true },
  { id: 'con', parent_id: null, name: 'Construction', name_mm: 'ဆောက်လုပ်ရေး', type: 'directory', is_active: true },
  { id: 'beauty', parent_id: null, name: 'Beauty & Salon', name_mm: 'အလှပြင်ဆိုင်', type: 'directory', is_active: true },
  { id: 'market', parent_id: null, name: 'Market', name_mm: 'စျေး', type: 'directory', is_active: true },
]
const DEF = [{ key: 'fashion', name: 'Clothing & Fashion', name_mm: 'အဝတ်အထည် / ဖက်ရှင်', icon: '👗', parent_id: 'market', label: 'စျေး > အဝတ်အထည် / ဖက်ရှင်', planned: 1 }]
const PLAN = [
  { id: 'a', name: 'Salon', from: 'gen', toId: 'beauty', toKey: null, fromLabel: 'G', toLabel: 'B', confidence: 'clear' },
  { id: 'b', name: 'Shop', from: 'gen', toId: null, toKey: 'fashion', fromLabel: 'G', toLabel: 'F', confidence: 'osm_type_only' },
  { id: 'c', name: 'Done', from: 'gen', toId: 'beauty', toKey: null, fromLabel: 'G', toLabel: 'B', confidence: 'clear' },
  { id: 'd', name: 'Moved', from: 'gen', toId: 'beauty', toKey: null, fromLabel: 'G', toLabel: 'B', confidence: 'clear' },
  { id: 'e', name: 'Gone', from: 'gen', toId: 'beauty', toKey: null, fromLabel: 'G', toLabel: 'B', confidence: 'clear' },
]
const LIVE = { a: { id: 'a', category_id: 'gen' }, b: { id: 'b', category_id: 'gen' },
  c: { id: 'c', category_id: 'beauty' }, d: { id: 'd', category_id: 'market' } }

describe('v9.52 plan integrity (audited numbers)', () => {
  it('311 existing + 334 assignments = 645 unique, from!=to, osm included', () => {
    expect(PLAN_952_META).toMatchObject({ existing: 311, assignments: 334, total: 645, osmTypeOnly: 87, ambiguousExcluded: 128, fuelExcluded: 3 })
    expect(PLAN_952.length).toBe(645)
    expect(new Set(PLAN_952.map((e) => e.id)).size).toBe(645)
    expect(PLAN_952.filter((e) => e.toId).length).toBe(311)
    expect(PLAN_952.filter((e) => e.toKey).length).toBe(334)
    expect(PLAN_952.filter((e) => e.confidence === 'osm_type_only').length).toBe(87)
    for (const e of PLAN_952) { expect(e.from).toBeTruthy(); if (e.toId) expect(e.toId).not.toBe(e.from) }
  })
  it('19 new categories, exact counts, general services absorbs <4 groups', () => {
    expect(NEW_CATEGORIES_952.length).toBe(19)
    const by = Object.fromEntries(NEW_CATEGORIES_952.map((c) => [c.key, c.planned]))
    expect(by).toEqual({ fashion: 66, vehicle: 46, sports: 30, building: 23, 'general-services': 37,
      attractions: 20, photo: 13, bakery: 13, internet: 12, cosmetics: 10, pets: 9, agriculture: 9,
      gold: 9, dental: 8, 'sports-goods': 8, training: 6, glasses: 6, tattoo: 5, hotpot: 4 })
    expect(Object.values(by).reduce((a, b) => a + b, 0)).toBe(334)
    for (const c of NEW_CATEGORIES_952) {
      expect(PLAN_952.filter((e) => e.toKey === c.key).length).toBe(c.planned)
      expect(c.name && c.name_mm && c.icon).toBeTruthy()
    }
    expect(Object.values(PLAN_952_META.smallGroupsFolded).reduce((a, b) => a + b, 0)).toBe(15)
  })
  it('Education guard, ambiguous + fuel excluded, training is a subcategory', () => {
    for (const e of PLAN_952) {
      expect(e.toId).not.toBe(PLAN_952_META.educationId)
      expect(e.toId).not.toBe(PLAN_952_META.privateHighId)
    }
    expect(NEW_CATEGORIES_952.find((c) => c.key === 'training').parent_id).toBe(PLAN_952_META.educationId)
    expect(EXCLUDED_952_IDS.length).toBe(131)
    const planIds = new Set(PLAN_952.map((e) => e.id))
    for (const id of EXCLUDED_952_IDS) expect(planIds.has(id)).toBe(false)
    // tattoo under Beauty, glasses under Health (audit merge notes)
    expect(NEW_CATEGORIES_952.find((c) => c.key === 'tattoo').label).toContain('အလှပြင်ဆိုင်')
    expect(NEW_CATEGORIES_952.find((c) => c.key === 'glasses').label).toContain('ကျန်းမာရေး')
  })
})

describe('v9.52 preview / CAS / undo (stateful fake)', () => {
  it('preview counts: ready/already/changed/missing + sectors + create list', () => {
    const p = classifyPlan(LIVE, CATS, PLAN, DEF)
    expect(p.counts).toMatchObject({ ready: 2, already: 1, changed: 1, missing: 1, 'target-missing': 0, total: 5 })
    expect(p.categoriesToCreate.map((d) => d.key)).toEqual(['fashion'])
    expect(p.sectors.reduce((a, s) => a + s.total, 0)).toBe(5)
  })
  it('inactive/gone target is never ready', () => {
    const cats = CATS.map((c) => c.id === 'beauty' ? { ...c, is_active: false } : c)
    expect(classifyPlan(LIVE, cats, PLAN, DEF).counts['target-missing']).toBe(3)
  })
  it('apply writes only category_id, re-run is 0 writes, undo restores, category left', async () => {
    const client = makeClient({ listings: Object.values(LIVE), categories: CATS })
    let p = await fetchReclassificationPreview(client, PLAN, DEF)
    const ensured = await ensureNewCategories(client, p.categories, p.categoriesToCreate)
    expect(ensured.created).toEqual(['fashion'])
    const res = await writeCategoryMoves(client, applyRows(p, ensured.ids))
    expect(res.succeeded.length).toBe(2); expect(res.failed.length).toBe(0)
    expect(client.state.listings.find((l) => l.id === 'a').category_id).toBe('beauty')
    expect(client.state.listings.find((l) => l.id === 'd').category_id).toBe('market') // changed, untouched
    // idempotent re-run
    p = await fetchReclassificationPreview(client, PLAN, DEF)
    expect(p.counts).toMatchObject({ ready: 0, already: 3 })
    expect(p.categoriesToCreate.length).toBe(0)
    const writesBefore = client.state.writes
    const again = await ensureNewCategories(client, p.categories, DEF) // reuse, no insert
    expect(again.created).toEqual([]); expect(client.state.inserts).toBe(1)
    expect((await writeCategoryMoves(client, applyRows(p, {}))).succeeded.length).toBe(0)
    expect(client.state.writes).toBe(writesBefore)
    // undo
    const undo = await writeCategoryMoves(client, undoRows(p))
    expect(undo.succeeded.length).toBe(3)
    expect(client.state.listings.filter((l) => l.category_id === 'gen').map((l) => l.id).sort()).toEqual(['a', 'b', 'c'])
    expect(client.state.categories.some((c) => c.name === 'Clothing & Fashion')).toBe(true)
  })
  it('0-row CAS (changed under us / RLS) is a failure, never success; cancel stops chunks', async () => {
    const client = makeClient({ listings: Object.values(LIVE), categories: CATS })
    const res = await writeCategoryMoves(client, [{ entry: PLAN[0], expect: 'market', write: 'beauty' }])
    expect(res.succeeded.length).toBe(0); expect(res.failed[0].error).toMatch(/0 rows/)
    const many = Array.from({ length: 45 }, (_, i) => ({ entry: { id: 'x' + i, name: 'x' }, expect: 'gen', write: 'beauty' }))
    let n = 0
    const cancelled = await writeCategoryMoves(client, many, { isCancelled: () => ++n > 1 })
    expect(cancelled.cancelled).toBe(true); expect(cancelled.attempted).toBe(20)
  })
  it('category match needs same parent; name or name_mm, case-insensitive', () => {
    expect(matchNewCategory(DEF[0], [{ id: '1', parent_id: null, name: 'Clothing & Fashion', name_mm: 'x' }])).toBe(null)
    expect(matchNewCategory(DEF[0], [{ id: '2', parent_id: 'market', name: 'clothing & fashion', name_mm: 'x' }]).id).toBe('2')
    expect(matchNewCategory(DEF[0], [{ id: '3', parent_id: 'market', name: 'x', name_mm: DEF[0].name_mm }]).id).toBe('3')
  })
})

describe('v9.52 wiring, Windows, changelog', () => {
  it('admin-only card atop Categories tab; plan only via Admin chunk', () => {
    const admin = read(join('pages', 'AdminPage.jsx'))
    expect(admin).toContain('{isAdmin && <AdminReclassification952 />}')
    expect(admin.indexOf('AdminReclassification952 />')).toBeLessThan(admin.indexOf('<CategoryManagerPage />'))
    expect(read('App.jsx')).toContain("lazyWithRetry(() => import('./pages/AdminPage'))")
    const lib = read(join('lib', 'reclassification952.js'))
    expect(lib).toContain(".update({ category_id: row.write })")
    expect(lib).toContain(".eq('category_id', row.expect)")
    expect(lib).not.toMatch(/\.delete\(|is_active: false|status:/)
    const card = read(join('components', 'AdminReclassification952.jsx'))
    expect(card).toContain("queryKey: ['listings']")
    expect(card).toContain("queryKey: ['home']")
    expect(card).not.toMatch(/overflow-x|whitespace-nowrap/)
  })
  it('Windows: backslash paths and CRLF sources', () => {
    const win = 'D:\\cherry-directory-main\\src\\lib\\reclassification952.js'
    expect(normalizeFsPath(win).endsWith('lib/reclassification952.js')).toBe(true)
    const win2 = 'D:\\cherry-directory-main\\src\\components\\AdminReclassification952.jsx'
    expect(normalizeFsPath(win2).endsWith('components/AdminReclassification952.jsx')).toBe(true)
    const crlf = read(join('lib', 'reclassification952.js')).replace(/\n/g, '\r\n')
    expect(crlf.replace(/\r\n/g, '\n')).toContain('export function classifyPlan')
  })
  it('9.52 changelog bullets, Header lead + history match, zero Admin', () => {
    const root = join(srcDir, '..')
    const changes = JSON.parse(readFileSync(join(root, 'version-changes.json'), 'utf8'))
    expect(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version).toBe('9.52')
    expect(changes['9.52'].changesMy.length).toBe(5)
    expect(changes['9.52'].changesEn.length).toBe(5)
    const header = read(join('components', 'Header.jsx'))
    expect(header).toContain("{ v: '9.52', date: '2026-12-19'")
    expect(header).toContain('LEAD_FALLBACK_MY_952')
    for (const i of changes['9.52'].changesMy) expect(header.split(i).length - 1).toBe(2)
    expect(JSON.stringify(changes['9.52'])).not.toMatch(/Admin/i)
  })
})
