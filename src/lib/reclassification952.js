// v9.52: one-tap reclassification of the audited listings (real DB
// category_id writes, admin card only). The plan (generated from the
// 2026-12-19 audit) is never written from the snapshot alone: every
// row is re-read live, classified, and written with a compare-and-
// swap (.eq id + .eq category_id=from) so a row changed since the
// audit is skipped, never forced. PostgREST + RLS can return success
// with 0 rows, so a write counts ONLY when exactly 1 row comes back
// carrying the target category. Only category_id is written.
import { withTimeout } from './withTimeout'
import { PLAN_952, NEW_CATEGORIES_952 } from './reclassification952Plan'

export const RECLASS_CHUNK = 20
const norm = (s) => String(s || '').trim().toLowerCase()

// Idempotent category match: same parent AND (name or name_mm equal,
// case-insensitive). A same-named category under a different parent
// is a different category.
export function matchNewCategory(def, categories) {
  return (categories || []).find((c) =>
    (c.parent_id || null) === (def.parent_id || null) &&
    (norm(c.name) === norm(def.name) || norm(c.name_mm) === norm(def.name_mm) ||
     norm(c.name) === norm(def.name_mm) || norm(c.name_mm) === norm(def.name))) || null
}

export function resolveNewCategories(categories, defs = NEW_CATEGORIES_952) {
  const out = {}
  for (const d of defs) out[d.key] = matchNewCategory(d, categories)?.id || null
  return out
}

// Classify every plan row against LIVE listings + categories.
// ready: still at `from` (new target may not exist yet — it is created
// on apply). already: at target. changed: anywhere else (skipped).
// missing: listing gone. target-missing: existing target gone/inactive
// or a new category's parent gone (never written blind).
export function classifyPlan(listingsById, categories, plan = PLAN_952, defs = NEW_CATEGORIES_952) {
  const resolved = resolveNewCategories(categories, defs)
  const catById = new Map((categories || []).map((c) => [c.id, c]))
  const defByKey = new Map(defs.map((d) => [d.key, d]))
  const items = plan.map((entry) => {
    const live = listingsById[entry.id] || null
    const to = entry.toId || resolved[entry.toKey] || null
    let status
    if (!live) status = 'missing'
    else if (entry.toId && (!catById.get(entry.toId) || catById.get(entry.toId).is_active === false)) status = 'target-missing'
    else if (entry.toKey && defByKey.get(entry.toKey)?.parent_id && !catById.get(defByKey.get(entry.toKey).parent_id)) status = 'target-missing'
    else if (to && live.category_id === to) status = 'already'
    else if (live.category_id === entry.from) status = 'ready'
    else status = 'changed'
    return { entry, live, to, status }
  })
  const counts = { ready: 0, already: 0, changed: 0, missing: 0, 'target-missing': 0, total: items.length }
  for (const i of items) counts[i.status]++
  const sectors = {}
  for (const i of items) {
    const k = `${i.entry.fromLabel} → ${i.entry.toLabel}`
    sectors[k] = sectors[k] || { label: k, ready: 0, already: 0, other: 0, total: 0 }
    sectors[k].total++
    if (i.status === 'ready') sectors[k].ready++
    else if (i.status === 'already') sectors[k].already++
    else sectors[k].other++
  }
  return {
    items, counts, resolved,
    sectors: Object.values(sectors).sort((a, b) => b.total - a.total),
    categoriesToCreate: defs.filter((d) => !resolved[d.key] &&
      items.some((i) => i.status === 'ready' && i.entry.toKey === d.key)),
  }
}

export async function fetchReclassificationPreview(client, plan = PLAN_952, defs = NEW_CATEGORIES_952) {
  const { data: categories, error } = await withTimeout(client
    .from('categories').select('id,parent_id,name,name_mm,icon,type,is_active')
    .eq('type', 'directory'), 30000, 'Reclassification categories')
  if (error) throw error
  const byId = {}
  for (let s = 0; s < plan.length; s += 100) {
    const ids = plan.slice(s, s + 100).map((e) => e.id)
    const { data, error: e2 } = await withTimeout(client
      .from('listings').select('id,name,name_mm,category_id,status')
      .in('id', ids), 30000, 'Reclassification listings')
    if (e2) throw e2
    for (const l of data || []) byId[l.id] = l
  }
  return { categories: categories || [], ...classifyPlan(byId, categories || [], plan, defs) }
}

// Create only the new categories the ready rows need; reuse any that
// already exist (match above). If an insert fails, re-read and match
// again before giving up (another admin may have just created it).
export async function ensureNewCategories(client, categories, defsToCreate) {
  const ids = {}
  let cats = [...(categories || [])]
  const created = []
  for (const def of defsToCreate) {
    const found = matchNewCategory(def, cats)
    if (found) { ids[def.key] = found.id; continue }
    const payload = {
      name: def.name, name_mm: def.name_mm, icon: def.icon, type: 'directory',
      sort_order: 999, parent_id: def.parent_id || null, description_mm: null,
      is_active: true, is_featured: false, updated_at: new Date().toISOString(),
    }
    const { data, error } = await withTimeout(client.from('categories')
      .insert(payload).select('id,parent_id,name,name_mm,icon,type,is_active'),
      30000, 'Create category ' + def.name)
    if (!error && data?.length === 1 && data[0].id) {
      ids[def.key] = data[0].id; cats.push(data[0]); created.push(def.key); continue
    }
    const { data: fresh } = await client.from('categories')
      .select('id,parent_id,name,name_mm,icon,type,is_active').eq('type', 'directory')
    const again = matchNewCategory(def, fresh || [])
    if (again) { ids[def.key] = again.id; cats = fresh; continue }
    throw new Error(`Category "${def.name_mm}" could not be created: ${error?.message || 'no row returned'}`)
  }
  return { ids, created, categories: cats }
}

// CAS writes in chunks. rows: [{entry, expect, write}]. 0 rows back =
// failure (changed under us or RLS), never success. Cancel is honoured
// between chunks; what already committed stays truthful and a re-run
// resumes from a fresh preview.
export async function writeCategoryMoves(client, rows, { onProgress, isCancelled, log, action = 'reclassify_952' } = {}) {
  const succeeded = [], failed = []
  let done = 0, cancelled = false
  for (let s = 0; s < rows.length; s += RECLASS_CHUNK) {
    if (isCancelled && isCancelled()) { cancelled = true; break }
    const chunk = rows.slice(s, s + RECLASS_CHUNK)
    const settled = await Promise.allSettled(chunk.map(async (row) => {
      const { data, error } = await withTimeout(client.from('listings')
        .update({ category_id: row.write })
        .eq('id', row.entry.id)
        .eq('category_id', row.expect)
        .select('id,category_id'), 30000, 'Reclassify listing')
      if (error) throw error
      if (!data || data.length !== 1 || data[0].category_id !== row.write) {
        throw new Error('0 rows updated (changed since preview, or permission refused)')
      }
      if (log) {
        try {
          const p = log({ action, table: 'listings', id: row.entry.id, name: row.entry.name,
            before: { category_id: row.expect }, after: { category_id: row.write } })
          if (p && typeof p.then === 'function') p.catch(() => {})
        } catch { /* audit never blocks the move */ }
      }
      return row
    }))
    settled.forEach((r, i) => {
      done++
      if (r.status === 'fulfilled') succeeded.push(r.value)
      else failed.push({ row: chunk[i], error: r.reason?.message || String(r.reason) })
    })
    if (onProgress) onProgress(done, rows.length)
  }
  return { succeeded, failed, cancelled, attempted: done }
}

export function applyRows(preview, createdIds = {}) {
  return preview.items.filter((i) => i.status === 'ready')
    .map((i) => ({ entry: i.entry, expect: i.entry.from, write: i.to || createdIds[i.entry.toKey] }))
    .filter((r) => r.write && r.write !== r.expect)
}

// Undo = the same CAS in reverse, only rows still at the target.
// Newly created categories are deliberately left in place (empty
// categories are visible but harmless; deleting them could orphan a
// listing filed there since).
export function undoRows(preview) {
  return preview.items.filter((i) => i.status === 'already' && i.to)
    .map((i) => ({ entry: i.entry, expect: i.to, write: i.entry.from }))
}
