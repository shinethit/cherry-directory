import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Upload, Download, CheckCircle, XCircle, FileSpreadsheet, Lock } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { useSEO } from '../hooks/useSEO'
import { useAppConfig } from '../contexts/AppConfigContext'
import { useAuditLog } from '../hooks/useAuditLog'
import { showError, showSuccess } from '../lib/toast'
import { parseCSV } from '../lib/csv'
import { mapSm3Category } from '../lib/sm3CategoryMap.js'
import { beginLongTask, endLongTask } from '../lib/longTask.js'
import InfoTip from '../components/InfoTip'
import { withTimeout } from '../lib/withTimeout'

const MAX_FILE_BYTES = 2 * 1024 * 1024 // 2MB

const COLUMNS = [
  { key: 'name',         label: 'name',         required: true,  example: 'Golden Palace Restaurant' },
  { key: 'name_mm',      label: 'name_mm',       required: false, example: 'ဂိုလ်ဒင်ပဲလက် စားသောက်ဆိုင်' },
  { key: 'category',     label: 'category',      required: true,  example: 'Restaurant & Food' },
  { key: 'city',         label: 'city',          required: false, example: 'Taunggyi' },
  { key: 'township',     label: 'township',      required: false, example: 'Aung Chan Tha' },
  { key: 'ward',         label: 'ward',          required: false, example: 'ဗိုလ်ချုပ်ရပ်ကွက်' },
  { key: 'address_mm',   label: 'address_mm',    required: false, example: 'ဗိုလ်ချုပ်လမ်း' },
  { key: 'phone_1',      label: 'phone_1',       required: false, example: '09123456789' },
  { key: 'phone_2',      label: 'phone_2',       required: false, example: '' },
  { key: 'viber',        label: 'viber',         required: false, example: '09123456789' },
  { key: 'telegram',     label: 'telegram',      required: false, example: '@handle' },
  { key: 'whatsapp',     label: 'whatsapp',      required: false, example: '09123456789' },
  { key: 'facebook',     label: 'facebook',      required: false, example: 'https://facebook.com/...' },
  { key: 'description_mm', label: 'description_mm', required: false, example: 'ဖော်ပြချက်...' },
  { key: 'latitude',     label: 'latitude',      required: false, example: '20.7856' },
  { key: 'longitude',    label: 'longitude',     required: false, example: '97.0364' },
]

function generateTemplate() {
  // S9 (v9.17): header row only — the live example row used to be
  // imported as a real listing when users forgot to delete it.
  const header = COLUMNS.map(c => c.key).join(',')
  const blob = new Blob([header + '\n'], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = 'cherry-directory-import-template.csv'; a.click()
  URL.revokeObjectURL(url)
}

// Normalize a phone to digits only (Myanmar digits ၀-၉ → 0-9 first)
// so '09 123' and '၀၉၁၂၃' dedupe to the same key.
const MY_DIGITS = { '၀': '0', '၁': '1', '၂': '2', '၃': '3', '၄': '4', '၅': '5', '၆': '6', '၇': '7', '၈': '8', '၉': '9' }
function normPhone(p) {
  return (p || '').replace(/[၀-၉]/g, d => MY_DIGITS[d]).replace(/\D/g, '')
}

function dedupeKey(name, phone, township, address) {
  // BI2 (v9.20): the key used to be name + phone only — two different
  // same-name businesses with no phone both keyed to `name|` and the
  // second was skipped as a duplicate. With a phone, name + phone is
  // the key; without one, township + address discriminate. With no
  // discriminator at all, there is no key — the row is not deduped.
  // v9.27: that "no key" case is now covered by dedupeKeyWithFallback
  // below (name + city) for the dedupe SET only. This strict function
  // still returns null, and the pre-retry live check uses it: only a
  // strict key can prove the FIRST attempt actually committed.
  const n = (name || '').trim().toLowerCase()
  const p = normPhone(phone)
  if (p) return n + '|' + p
  const t = (township || '').trim().toLowerCase()
  const a = (address || '').trim().toLowerCase()
  if (!t && !a) return null
  return n + '|' + t + '|' + a
}

// v9.27 — name+city fallback key for the dedupe SET (see dedupeKey
// above for the strict key). A row with no phone, no township and no
// address has no strict key, so a fresh re-import of the same file
// used to insert it AGAIN — 12 such rows in the 874-row sm3 import
// (file rows 3, 4, 6, 8, 9, 10, 11, 12, 13, 15, 634, 635) went live
// with nothing to dedupe them against. The fallback keys them by
// normalised name + effective city (the same city the insert stores:
// row.city, else the first configured city, else 'Taunggyi').
// TRADEOFF (BI2, accepted): two genuinely distinct same-name,
// no-phone businesses in the same city now collide and the second is
// skipped as a duplicate — visible in the Skipped list, where the
// user can see it — versus the certain live duplicates on re-import
// without it. Verified against the sm3 CSV: no two null-key rows share
// name+city, and no null-key row shares name+city with a
// phone-carrying row, so the fallback skips nothing it should not.
export function fallbackDedupeKey(name, city) {
  const n = (name || '').trim().toLowerCase()
  const c = (city || '').trim().toLowerCase()
  return n + '|' + c
}

export function dedupeKeyWithFallback(name, phone, township, address, city) {
  return dedupeKey(name, phone, township, address) ?? fallbackDedupeKey(name, city)
}

// v9.27: human-readable detail for a failed insert, for the per-row
// error line. Supabase errors carry message + code (e.g. RLS '42501',
// unique-violation '23505'); a thrown fetch abort carries only a
// message. The old code swallowed both behind a fixed string.
export function describeInsertError(err) {
  if (err == null) return 'Insert failed'
  if (typeof err === 'string') return err
  const msg = err.message || String(err)
  return err.code ? msg + ' [code ' + err.code + ']' : msg
}

const RETRY_DELAY_MS = 500 // v9.27: pause before the single retry of a thrown insert

// v9.26: import checkpoint — persisted to localStorage after every chunk
// so a reload mid-import can resume instead of starting over or
// duplicating rows. Rows are skipped BY INDEX on resume: index skipping
// is the primary guard and dedupe is only a second layer. (v9.27: the
// dedupe layer now also covers rows with no phone and no
// township/address, via the name+city fallback key — but index skipping
// stays primary, because the fallback key cannot tell two same-name
// same-city businesses apart.)
export const BULK_IMPORT_CHECKPOINT_KEY = 'cherry-bulk-import-checkpoint'
const CHECKPOINT_LIST_LIMIT = 50

export function loadBulkImportCheckpoint() {
  try {
    const raw = localStorage.getItem(BULK_IMPORT_CHECKPOINT_KEY)
    if (!raw) return null
    const cp = JSON.parse(raw)
    if (!cp || cp.version !== 1 || typeof cp.nextIndex !== 'number' || !cp.fileName) return null
    return cp
  } catch {
    return null
  }
}

export function saveBulkImportCheckpoint(cp) {
  try {
    // Errors/skipped lists are bounded — a 1,000-row file must not grow
    // the stored checkpoint without limit.
    const bounded = {
      ...cp,
      errors: (cp.errors || []).slice(0, CHECKPOINT_LIST_LIMIT),
      skipped: (cp.skipped || []).slice(0, CHECKPOINT_LIST_LIMIT),
    }
    localStorage.setItem(BULK_IMPORT_CHECKPOINT_KEY, JSON.stringify(bounded))
  } catch {
    // Storage unavailable/full — the import still proceeds in memory.
  }
}

export function clearBulkImportCheckpoint() {
  try {
    localStorage.removeItem(BULK_IMPORT_CHECKPOINT_KEY)
  } catch {
    // Ignore — nothing to resume from either way.
  }
}

export function checkpointFileMatches(cp, file) {
  return !!cp && !!file
    && cp.fileName === file.name
    && cp.fileSize === file.size
    && cp.fileLastModified === file.lastModified
}

export default function BulkImportPage() {
  const navigate = useNavigate()
  const { profile, isAdmin, isModerator, loading: authLoading } = useAuth()
  const { log } = useAuditLog()
  const config = useAppConfig()
  useSEO({ title: 'Bulk Import' })

  const fileRef = useRef(null)
  const cancelRef = useRef(false)
  // v9.26: checkpoint of an interrupted import (localStorage) + the row
  // index a matching re-selected file resumes from.
  const [checkpoint, setCheckpoint] = useState(() => loadBulkImportCheckpoint())
  const [resumeFrom, setResumeFrom] = useState(null)
  const fileMetaRef = useRef(null)
  const longTaskRef = useRef(false)
  const [preview, setPreview] = useState(null)
  const [fileName, setFileName] = useState('')
  const [results, setResults] = useState(null)
  const [importing, setImporting] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  const [progress, setProgress] = useState(0)
  const [categories, setCategories] = useState([])
  const [categoriesError, setCategoriesError] = useState(false)

  // v9.48: a failed category load used to fail every import row as
  // category-not-found with no explanation. Timeout + visible retry.
  async function loadCategories() {
    setCategoriesError(false)
    try {
      const { data, error } = await withTimeout(
        supabase.from('categories').select('*').eq('type', 'directory'),
        30000, 'Bulk import categories')
      if (error) throw error
      setCategories(data || [])
    } catch (err) {
      console.warn('Failed to load categories for import:', err)
      setCategoriesError(true)
    }
  }
  useEffect(() => { loadCategories() }, [])

  // v9.26: warn before leaving mid-import — a reload aborts the loop
  // part-way (the checkpoint lets it resume, but the user should know).
  useEffect(() => {
    if (!importing) return undefined
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [importing])

  // v9.26: if the component unmounts mid-import (e.g. a service-worker
  // reload), release the long-task hold so the app can update.
  useEffect(() => () => {
    if (longTaskRef.current) {
      longTaskRef.current = false
      endLongTask()
    }
  }, [])

  function handleFile(e) {
    const file = e.target.files?.[0]
    // v9.48: reset the input so re-choosing the SAME csv after an
    // import fires onChange again (it used to be a dead tap).
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_FILE_BYTES) {
      showError('ဖိုင် အရွယ်အစား 2MB ထက် မကျော်ရပါ')
      e.target.value = ''
      return
    }
    setFileName(file.name)
    setResults(null)
    setCancelled(false)
    cancelRef.current = false
    // v9.26: file identity for the checkpoint (name + size + lastModified).
    fileMetaRef.current = { name: file.name, size: file.size, lastModified: file.lastModified }
    const reader = new FileReader()
    reader.onload = ev => {
      const parsed = parseCSV(ev.target.result)
      // Validate headers BEFORE parsing rows into a preview: a file
      // without the required columns used to preview (and import) as
      // all-errors.
      const missing = ['name', 'category'].filter(h => !parsed.headers.includes(h))
      if (missing.length > 0) {
        showError('CSV header မှားနေသည် — လိုအပ်သည်: ' + missing.join(', '))
        e.target.value = ''
        setFileName('')
        setPreview(null)
        return
      }
      if (!parsed.rows.length) {
        showError('CSV တွင် data row မရှိပါ')
        e.target.value = ''
        setFileName('')
        setPreview(null)
        return
      }
      // S12 (v9.17): cap rows at 1,000/file — larger files time out
      // mid-import and leave a half-imported batch.
      if (parsed.rows.length > 1000) {
        showError('ဖိုင် တစ်ခု အများဆုံး ၁၀၀၀ row သာ — ဖိုင်ကို ခွဲပါ')
        e.target.value = ''
        setFileName('')
        setPreview(null)
        return
      }
      // v9.26: the same file as an interrupted import — offer resume
      // from the checkpoint's next row instead of starting over.
      const cp = loadBulkImportCheckpoint()
      if (cp && checkpointFileMatches(cp, file) && cp.nextIndex > 0 && cp.nextIndex < parsed.rows.length) {
        setCheckpoint(cp)
        setResumeFrom(cp.nextIndex)
      } else {
        setResumeFrom(null)
      }
      setPreview(parsed)
    }
    reader.onerror = () => {
      showError('ဖိုင် ဖတ်မရပါ — ဖိုင်ကို ပြန်ရွေးပါ')
      e.target.value = ''
      setFileName('')
      setPreview(null)
    }
    reader.readAsText(file, 'UTF-8')
  }

  async function handleImport(resumeFromIndex = null) {
    const rows = preview?.rows
    if (!rows?.length) return
    if (!profile?.id) {
      showError('Login ဝင်ပြီးမှ Import လုပ်နိုင်သည်')
      return
    }
    // Fresh run — a previous cancel must not abort this one.
    cancelRef.current = false
    setCancelled(false)
    setImporting(true)

    // v9.26: resume — a checkpoint from an interrupted run restores the
    // counters and the next row index. Rows are skipped BY INDEX: index
    // skipping is the primary guard and dedupe is only a second layer
    // (v9.27: dedupe now also covers no-phone rows via the name+city
    // fallback key, but index skipping stays primary).
    const resuming = resumeFromIndex !== null && checkpoint?.nextIndex === resumeFromIndex
    const startIndex = resuming ? resumeFromIndex : 0
    const activeFileName = fileMetaRef.current?.name || fileName
    const batchId = resuming && checkpoint.batchId ? checkpoint.batchId : crypto.randomUUID()
    let success = resuming ? (checkpoint.success || 0) : 0
    let failed = resuming ? (checkpoint.failed || 0) : 0
    let errors = resuming ? [...(checkpoint.errors || [])] : []
    let skipped = resuming ? [...(checkpoint.skipped || [])] : []
    setProgress(Math.round((startIndex / rows.length) * 100))

    // A fresh import supersedes any stale checkpoint for another file.
    if (!resuming) {
      clearBulkImportCheckpoint()
      setCheckpoint(null)
      setResumeFrom(null)
    }

    // v9.26: hold service-worker updates until this import finishes so
    // a deploy cannot reload the page mid-loop (longTask.js contract).
    beginLongTask()
    longTaskRef.current = true

    const catMap = {}
    categories.forEach(c => {
      if (c.name) catMap[c.name.toLowerCase().trim()] = c.id
      if (c.name_mm) catMap[c.name_mm.trim()] = c.id
    })

    // A resumed run reuses the 'processing' bulk_imports row from the
    // interrupted run instead of opening a second one.
    let importRec = null
    let importRecError = null
    if (resuming && checkpoint.importId) {
      importRec = { id: checkpoint.importId }
    } else {
      const created = await supabase.from('bulk_imports').insert({
        user_id: profile.id,
        file_name: activeFileName,
        row_total: rows.length,
        status: 'processing',
      }).select().single()
      importRec = created.data
      importRecError = created.error
    }

    // The bulk_imports insert can fail (e.g. RLS) — without a batch
    // record there is nothing to update later, so stop honestly
    // instead of crashing on importRec.id.
    if (importRecError || !importRec) {
      console.warn('Bulk import record failed:', importRecError)
      showError('Import မှတ်တမ်း ဖန်တီးမရပါ')
      setImporting(false)
      endLongTask()
      longTaskRef.current = false
      return
    }

    // Dedupe set: existing listings (name + normalized phone) plus
    // rows already accepted from this file. Paginated in pages of
    // 1,000 — PostgREST's default page size is 1,000, so a single
    // select() silently covered only the first 1,000 rows and
    // duplicates of older listings sailed through as new rows.
    // v9.27: `city` is selected too, so live rows with no phone and no
    // township/address get the same name+city fallback key as the
    // incoming row (dedupeKeyWithFallback) — otherwise a re-import
    // would duplicate them.
    const seenKeys = new Set()
    try {
      const PAGE = 1000
      for (let from = 0; ; from += PAGE) {
        const { data: existing, error: dedupeErr } = await supabase
          .from('listings')
          .select('name, phone_1, township, address_mm, city')
          .order('id')
          .range(from, from + PAGE - 1)
        if (dedupeErr) throw dedupeErr
        ;(existing || []).forEach(l => { const k = dedupeKeyWithFallback(l.name, l.phone_1, l.township, l.address_mm, l.city?.trim() || (config.cities?.[0] || 'Taunggyi')); if (k) seenKeys.add(k) })
        if ((existing || []).length < PAGE) break
      }
    } catch (e) {
      console.warn('Dedupe lookup failed — file-only dedupe:', e)
    }

    const BATCH_SIZE = 20;
    const totalRows = rows.length;

    for (let i = startIndex; i < totalRows; i += BATCH_SIZE) {
      // Cancel is checked between batches — closing the tab mid-run
      // still leaves a 'processing' row (unavoidable client-side), but
      // cancelling in-app now marks the row instead of abandoning it.
      if (cancelRef.current) break
      const chunk = rows.slice(i, i + BATCH_SIZE);
      const inserts = [];

      for (let j = 0; j < chunk.length; j++) {
        const row = chunk[j];
        const rowNum = i + j + 2;
        
        if (!row.name?.trim()) {
          errors.push({ row: rowNum, field: 'name', message: 'Name is required' });
          failed++;
          continue;
        }

        // v9.26: sm3 categories — map the raw value first ('Insurance
        // Agent' → 'Insurance'); a null map falls back to the live
        // catMap lookup, so Admin-added categories still resolve.
        // Unmapped values still fail per-row below — never a silent
        // အထွေထွေ fallback.
        const mappedCategory = mapSm3Category(row.category)
        const categoryName = mappedCategory ?? row.category
        const catId = catMap[categoryName?.toLowerCase().trim()] || catMap[categoryName?.trim()] || null;
        // M5 (v9.17): an empty category is an error like a missing name —
        // it used to import with category_id null and vanish from the
        // Directory (which filters by category).
        if (!catId) {
          errors.push({ row: rowNum, field: 'category', message: row.category ? 'Category "' + row.category + '" not found' : 'Category is required' });
          failed++;
          continue;
        }

        // S10 (v9.17): lat/lng range — an out-of-range coordinate used
        // to insert fine and then break the map pin.
        const lat = row.latitude ? parseFloat(row.latitude) : null
        const lng = row.longitude ? parseFloat(row.longitude) : null
        if ((lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) || (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180))) {
          errors.push({ row: rowNum, field: 'location', message: 'Latitude/Longitude မှားနေသည်' });
          failed++;
          continue;
        }

        // v9.27: the effective city is computed once — the insert
        // stores it, and the name+city fallback dedupe key uses the
        // same value, so the two can never disagree.
        const effectiveCity = row.city?.trim() || (config.cities?.[0] || 'Taunggyi')
        // v9.27: strictKey (phone / township+address) is kept for the
        // pre-retry live check; key is the dedupe key actually used,
        // falling back to name+city when there is no strict key.
        const strictKey = dedupeKey(row.name, row.phone_1, row.township, row.address_mm)
        const key = strictKey ?? fallbackDedupeKey(row.name, effectiveCity)
        if (key && seenKeys.has(key)) {
          skipped.push({ row: rowNum, field: 'duplicate', message: '"' + row.name.trim() + '" ထပ်နေသည် — ကျော်လိုက်သည်' });
          continue;
        }
        if (key) seenKeys.add(key)

        inserts.push({
          record: {
            name: row.name.trim(),
            name_mm: row.name_mm?.trim() || null,
            description_mm: row.description_mm?.trim() || null,
            category_id: catId,
            // BI3 (v9.20): the default city comes from config, not a
            // hardcoded 'Taunggyi'. Note: config.app_city is the Myanmar
            // display name ('တောင်ကြီးမြို့'), which does not match the
            // Latin city column — the default is the first configured
            // city (the primary city), falling back to 'Taunggyi'.
            city: effectiveCity,
            township: row.township?.trim() || null,
            ward: row.ward?.trim() || null,
            address_mm: row.address_mm?.trim() || null,
            phone_1: row.phone_1?.trim() || null,
            phone_2: row.phone_2?.trim() || null,
            viber: row.viber?.trim() || null,
            telegram: row.telegram?.trim() || null,
            whatsapp: row.whatsapp?.trim() || null,
            facebook: row.facebook?.trim() || null,
            latitude: lat,
            longitude: lng,
            submitted_by: profile.id,
            // Imported rows go to the admin approve queue, never live.
            status: 'pending',
          },
          rowNum,
          strictKey,
        });
      }

      // One bad row must not fail the whole chunk — insert per row
      // and report each result separately.
      if (inserts.length > 0) {
        const settled = await Promise.allSettled(
          inserts.map(({ record }) => supabase.from('listings').insert(record))
        )
        // v9.27: thrown (rejected) inserts are retried ONCE below.
        // Fulfilled-with-error inserts are NOT retried — the DB
        // rejected the row (RLS / constraint / bad value) and a second
        // identical insert cannot succeed. The 874-row sm3 import lost
        // 23 rows to a transient window (chunk 27 all 17 insertable
        // rows, chunk 28's first 6) with no retry at all.
        const thrown = []
        settled.forEach((res, idx) => {
          const rowNum = inserts[idx].rowNum
          if (res.status === 'fulfilled' && !res.value.error) {
            success++
          } else if (res.status === 'rejected') {
            thrown.push({ ...inserts[idx], reason: res.reason })
          } else {
            // v9.27: surface the real error — the fixed string alone
            // ('ထည့်သွင်းမရပါ') told the user nothing about WHY the
            // row failed, so a transient outage looked identical to a
            // bad row. Other error kinds (name/category/location)
            // keep their existing messages unchanged.
            const detail = describeInsertError(res.value.error)
            console.warn('Bulk import row insert failed:', rowNum, detail)
            errors.push({ row: rowNum, field: '-', message: 'ထည့်သွင်းမရပါ (' + detail + ')' })
            failed++
          }
        })
        for (const item of thrown) {
          const { record, rowNum, strictKey } = item
          // The first attempt may have committed while its response
          // was lost (20 s fetch timeout / dropped connection). Before
          // retrying, re-check live by the strict dedupe key (one
          // SELECT by name, keyed in JS): if the row is now live,
          // count it as success instead of re-inserting it.
          let alreadyLive = false
          if (strictKey) {
            try {
              const { data: candidates, error: lookupErr } = await supabase
                .from('listings')
                .select('name, phone_1, township, address_mm')
                .eq('name', record.name)
              if (!lookupErr) {
                alreadyLive = (candidates || []).some(l => dedupeKey(l.name, l.phone_1, l.township, l.address_mm) === strictKey)
              }
            } catch (e) {
              console.warn('Bulk import retry lookup failed — retrying anyway:', rowNum, e?.message || e)
            }
          }
          // No strict key (no phone, township or address): the live
          // check cannot tell this row from another same-name row, so
          // it cannot run — retry anyway. Residual risk: if the first
          // attempt actually committed and only its response was lost,
          // the retry inserts a duplicate. Those rows are a small
          // minority, and the name+city fallback dedupe still
          // protects a later re-import of the same file.
          if (alreadyLive) {
            success++
            continue
          }
          await new Promise(r => setTimeout(r, RETRY_DELAY_MS))
          try {
            const { error } = await supabase.from('listings').insert(record)
            if (!error) {
              success++
            } else {
              const detail = describeInsertError(error)
              console.warn('Bulk import row insert failed on retry:', rowNum, detail)
              errors.push({ row: rowNum, field: '-', message: 'ထည့်သွင်းမရပါ (' + detail + ')' })
              failed++
            }
          } catch (e) {
            const detail = describeInsertError(e)
            console.warn('Bulk import row insert failed on retry:', rowNum, detail)
            errors.push({ row: rowNum, field: '-', message: 'ထည့်သွင်းမရပါ (' + detail + ')' })
            failed++
          }
        }
      }
      
      setProgress(Math.round(((i + chunk.length) / totalRows) * 100));
      // v9.26: checkpoint after every chunk — a reload mid-import
      // resumes from here instead of starting over or duplicating rows.
      const nextIndex = i + chunk.length
      if (nextIndex < totalRows) {
        saveBulkImportCheckpoint({
          version: 1,
          fileName: activeFileName,
          fileSize: fileMetaRef.current?.size ?? null,
          fileLastModified: fileMetaRef.current?.lastModified ?? null,
          nextIndex,
          total: totalRows,
          success, failed, errors, skipped,
          importId: importRec.id, batchId,
        })
      }
      // delay to avoid rate limit
      await new Promise(r => setTimeout(r, 500));
    }

    // A 90%-failed import is NOT 'done'. bulk_imports has no
    // row_skipped column and no meta/notes field — the only free-form
    // column is errors (jsonb), so the skipped count and batchId are
    // stored there as a summary entry (nothing reads bulk_imports rows
    // in the app today).
    // NOTE: 'partial'/'cancelled' are not in the current DB check
    // constraint (status in ('processing','done','failed')) — Track 5
    // must widen it; until then the update below falls back to 'done'
    // so the row never stays 'processing' forever.
    const wasCancelled = cancelRef.current
    const finalStatus = wasCancelled ? 'cancelled'
      : failed === totalRows ? 'failed'
      : (failed > 0 || skipped.length > 0) && success > 0 ? 'partial'
      : 'done'
    const summaryEntry = {
      row: 0,
      field: 'summary',
      message: `batch ${batchId} • skipped ${skipped.length} duplicate row(s)${wasCancelled ? ' • cancelled by user' : ''}`,
    }
    const updatePayload = {
      row_success: success, row_failed: failed,
      errors: [...errors, summaryEntry],
      status: finalStatus,
    }
    let { error: updateErr } = await supabase.from('bulk_imports').update(updatePayload).eq('id', importRec.id)
    if (updateErr && (finalStatus === 'partial' || finalStatus === 'cancelled')) {
      console.warn(`bulk_imports status '${finalStatus}' rejected (check constraint needs widening) — falling back to 'done':`, updateErr.message)
      const retry = await supabase.from('bulk_imports').update({ ...updatePayload, status: 'done' }).eq('id', importRec.id)
      updateErr = retry.error
    }
    if (updateErr) console.warn('Failed to update bulk_imports record:', updateErr)

    // v9.26: the run finished (or was cancelled) and the bulk_imports
    // row now carries its final status — no checkpoint to resume from.
    // A cancelled run is NOT resumed: the user chose to stop it.
    clearBulkImportCheckpoint()
    setCheckpoint(null)
    setResumeFrom(null)
    endLongTask()
    longTaskRef.current = false

    // Audit log is fire-and-forget — it must never delay the result.
    log({
      action: 'bulk_import',
      table: 'listings',
      name: activeFileName,
      meta: { batch_id: batchId, total: totalRows, success, failed, skipped: skipped.length, cancelled: wasCancelled },
    }).then(ok => { if (!ok) console.warn('Audit log failed for bulk import') })

    setResults({ success, failed, errors, skipped, total: totalRows, cancelled: wasCancelled })
    setImporting(false)
    if (wasCancelled) showError(`Import ရပ်လိုက်ပြီးပါပြီ — ${success} ခု ထည့်ပြီးသည်`)
    else if (success > 0) showSuccess(`✓ ${success} ခု Import ပြီးပါပြီ (Admin အတည်ပြုရန် စောင့်ဆိုင်းနေသည်)`)
  }

  function handleCancelImport() {
    cancelRef.current = true
  }

  // v9.26: resume an interrupted import from its checkpoint.
  function handleResumeClick() {
    // A matching file is already loaded — resume straight away.
    if (preview?.rows?.length && resumeFrom !== null) {
      handleImport(resumeFrom)
      return
    }
    // Otherwise the user must re-select the same file first; the
    // preview then offers "Resume import — row N" (no auto-start:
    // starting from the file-reader callback could run before the
    // categories have loaded and fail every row).
    fileRef.current?.click()
  }

  function handleDiscardCheckpoint() {
    clearBulkImportCheckpoint()
    setCheckpoint(null)
    setResumeFrom(null)
  }

  // Admin/mod-only: guests (profile === null) used to crash at
  // profile.id. Wait for auth, then show a lock screen.
  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60dvh] px-8 text-center">
        <p className="text-white/50 font-myanmar">စစ်ဆေးနေသည်...</p>
      </div>
    )
  }

  if (!isAdmin && !isModerator) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60dvh] px-8 text-center gap-3">
        <Lock size={32} className="text-white/30" />
        <p className="text-white/50 font-myanmar">🔒 Admin / Moderator သာ Import လုပ်နိုင်သည်</p>
        <button onClick={() => navigate('/')} className="btn-primary text-xs px-4 py-2">Home ပြန်မည်</button>
      </div>
    )
  }

  return (
    <div className="pb-10">
      <div className="flex items-center gap-3 px-4 py-3">
        <button onClick={() => navigate(-1)} className="w-9 h-9 rounded-xl bg-white/8 flex items-center justify-center">
          <ArrowLeft size={18} className="text-white" />
        </button>
        <div>
          <h1 className="font-display font-bold text-lg text-white flex items-center gap-1">Bulk Import<InfoTip text="CSV ဖြင့် လုပ်ငန်းများ တစ်ပြိုင်တည်း ထည့်သွင်းမည်" /></h1>
        </div>
      </div>

      <div className="px-4 space-y-4">
        <div className="card-dark rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-brand-600/40 text-brand-300 text-xs font-bold flex items-center justify-center">1</span>
            <p className="text-sm font-display font-semibold text-white">Template ဒေါင်းလုတ်လုပ်ပါ</p>
          </div>
          <button onClick={generateTemplate} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600/20 border border-brand-400/30 text-brand-300 text-sm hover:bg-brand-600/30 transition-colors">
            <Download size={15} /> Template CSV ဒေါင်းလုတ်
          </button>
          {/* Required columns (G5) — visible on the page, not only in the template */}
          <p className="text-[11px] text-white/60 font-myanmar leading-relaxed">
            လိုအပ်သော column: <span className="text-white/80 font-bold">name, category</span> • ကျန်သော column (name_mm, city, township, ward, address_mm, phone_1, phone_2, viber, telegram, whatsapp, facebook, description_mm, latitude, longitude) များ မထည့်လဲ ရသည်
          </p>
        </div>

        <div className="card-dark rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-brand-600/40 text-brand-300 text-xs font-bold flex items-center justify-center">2</span>
            <p className="text-sm font-display font-semibold text-white">CSV ဖိုင် ရွေးချယ်ပါ (အများဆုံး 2MB)</p>
          </div>

          {categoriesError && categories.length === 0 && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 flex items-center justify-between gap-2">
              <p className="text-xs text-red-300 font-myanmar">အမျိုးအစားများ တင်မရသေးပါ — Import မလုပ်ခင် ပြန်တင်ပါ</p>
              <button type="button" onClick={loadCategories} className="text-xs text-red-200 underline font-myanmar flex-shrink-0">ပြန်ကြိုးစားမည်</button>
            </div>
          )}
          <label
            className="flex flex-col items-center justify-center h-28 rounded-2xl border-2 border-dashed border-white/15 hover:border-brand-400/40 cursor-pointer transition-colors"
          >
            {fileName ? (
              <>
                <FileSpreadsheet size={28} className="text-brand-300 mb-2" />
                <p className="text-sm text-white/70 font-semibold">{fileName}</p>
                <p className="text-xs text-white/60 mt-0.5">{preview?.rows?.length || 0} rows detected</p>
              </>
            ) : (
              <>
                <Upload size={28} className="text-white/20 mb-2" />
                <p className="text-sm text-white/60">CSV ဖိုင် ရွေးချယ်ရန် နှိပ်ပါ</p>
              </>
            )}
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
          </label>
        </div>

        {/* v9.26: interrupted import — resume from the checkpoint
            instead of starting over. */}
        {checkpoint && !results && !importing && (
          <div className="card-dark rounded-2xl p-4 space-y-3 border border-amber-500/30">
            <p className="text-sm font-display font-semibold text-amber-300">⏸ Import တစ်ဝက် ရပ်နေသည်</p>
            <p className="text-xs text-white/70 font-myanmar leading-relaxed">
              {checkpoint.fileName} — row {checkpoint.nextIndex + 1} မှ {checkpoint.total} အထိ ကျန်နေသည် (ထည့်ပြီး {checkpoint.success || 0} ခု)
            </p>
            <p className="text-[11px] text-white/60 font-myanmar leading-relaxed">
              ဖိုင်ကို ပြန်ရွေးပြီး Resume နှိပ်ပါ — ထည့်ပြီးသား row များ ထပ်မထည့်ပါ
            </p>
            <div className="flex gap-2">
              <button onClick={handleResumeClick} className="btn-primary flex-1 text-sm">Resume import</button>
              <button onClick={handleDiscardCheckpoint} className="btn-ghost flex-1 text-sm">Discard</button>
            </div>
          </div>
        )}

        {preview && preview.rows.length > 0 && !results && (
          <div className="card-dark rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-display font-semibold text-white">Preview</p>
              <span className="badge bg-brand-700/60 text-brand-200">{preview.rows.length} rows</span>
            </div>

            {/* First 5 rows as a table (G5) — check the data before importing */}
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-white/60 border-b border-white/10">
                    {['name', 'name_mm', 'category', 'city', 'phone_1'].map(h => (
                      <th key={h} className="px-2 py-1.5 font-semibold whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.slice(0, 5).map((r, i) => (
                    <tr key={i} className="border-b border-white/5 last:border-0">
                      <td className="px-2 py-1.5 text-white/80 truncate max-w-[120px]">{r.name || '—'}</td>
                      <td className="px-2 py-1.5 text-white/80 truncate max-w-[100px]">{r.name_mm || '—'}</td>
                      <td className="px-2 py-1.5 text-white/80 truncate max-w-[110px]">{r.category || '—'}</td>
                      <td className="px-2 py-1.5 text-white/80 truncate max-w-[80px]">{r.city || '—'}</td>
                      <td className="px-2 py-1.5 text-white/80 truncate max-w-[90px]">{r.phone_1 || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.rows.length > 5 && (
                <p className="text-[10px] text-white/60 px-2 py-1.5 font-myanmar">…နောက်ထပ် {preview.rows.length - 5} rows ရှိသည်</p>
              )}
            </div>

            <button onClick={() => handleImport(resumeFrom)} disabled={importing} className="btn-primary w-full text-sm flex items-center justify-center gap-2 relative overflow-hidden">
              {importing ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  Import လုပ်နေသည်... {progress}%
                  <div className="absolute bottom-0 left-0 h-1 bg-white/30 transition-all" style={{ width: progress + '%' }} />
                </>
              ) : resumeFrom !== null ? (
                <><Upload size={15} /> Resume import — row {resumeFrom + 1} မှ {preview.rows.length} အထိ</>
              ) : (
                <><Upload size={15} /> {preview.rows.length} လုပ်ငန်း Import လုပ်မည်</>
              )}
            </button>
            {/* v9.26: imported shops DO earn points — +10 on import via
                the submit trigger, +20 more when an admin approves them. */}
            <div className="flex justify-center"><InfoTip text="Import လုပ်တဲ့ ဆိုင်တိုင်းအတွက် အမှတ် +10 ရပြီး၊ Admin အတည်ပြုပြီးရင် +20 ထပ်ရမည်" /></div>
            {importing && (
              <button onClick={handleCancelImport} className="btn-ghost w-full text-sm">
                Import ရပ်မည် (ထည့်ပြီးသားများ ကျန်မည်)
              </button>
            )}
          </div>
        )}

        {results && (
          <div className="card-dark rounded-2xl p-4 space-y-4">
            <p className="text-sm font-display font-bold text-white">
              {results.cancelled ? 'Import ရပ်လိုက်ပြီးပါပြီ' : 'Import ပြီးပါပြီ'}
              {results.failed > 0 && results.success > 0 && !results.cancelled ? ' (အချို့ မအောင်မြင်)' : ''}
            </p>
            <div className="grid grid-cols-4 gap-2">
              <div className="bg-white/5 rounded-xl p-3 text-center">
                <p className="font-display font-bold text-xl text-white truncate">{results.total}</p>
                <p className="text-[9px] text-white/60">Total</p>
              </div>
              <div className="bg-green-500/10 rounded-xl p-3 text-center border border-green-500/20">
                <p className="font-display font-bold text-xl text-green-400 truncate">{results.success}</p>
                <p className="text-[9px] text-green-400/60">Success</p>
              </div>
              <div className={'rounded-xl p-3 text-center border ' + (results.failed > 0 ? 'bg-red-500/10 border-red-500/20' : 'bg-white/5 border-white/5')}>
                <p className={'truncate font-display font-bold text-xl ' + (results.failed > 0 ? 'text-red-400' : 'text-white/60')}>{results.failed}</p>
                <p className={'text-[9px] ' + (results.failed > 0 ? 'text-red-400/60' : 'text-white/60')}>Failed</p>
              </div>
              <div className={'rounded-xl p-3 text-center border ' + (results.skipped.length > 0 ? 'bg-amber-500/10 border-amber-500/20' : 'bg-white/5 border-white/5')}>
                <p className={'truncate font-display font-bold text-xl ' + (results.skipped.length > 0 ? 'text-amber-400' : 'text-white/60')}>{results.skipped.length}</p>
                <p className={'text-[9px] ' + (results.skipped.length > 0 ? 'text-amber-400/60' : 'text-white/60')}>Skipped</p>
              </div>
            </div>

            {results.errors.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                <p className="text-xs text-red-400 font-display font-semibold">Errors ({results.errors.length})</p>
                {results.errors.map((e, i) => (
                  <div key={i} className="flex items-start gap-2 text-[10px] text-red-300/80">
                    <XCircle size={12} className="flex-shrink-0 mt-0.5" />
                    <span>Row {e.row}: {e.message}</span>
                  </div>
                ))}
              </div>
            )}

            {results.skipped.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                <p className="text-xs text-amber-400 font-display font-semibold">Skipped — ထပ်နေလို့ ကျော်လိုက်သည် ({results.skipped.length})</p>
                {results.skipped.map((e, i) => (
                  <div key={i} className="flex items-start gap-2 text-[10px] text-amber-300/80">
                    <CheckCircle size={12} className="flex-shrink-0 mt-0.5" />
                    <span>Row {e.row}: {e.message}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Imported rows are pending — they appear only after an admin approves them (G10) */}
            <p className="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 font-myanmar">
              ⏳ Pending အခြေအနေ — Admin အတည်ပြုပြီးမှ Directory တွင် ပေါ်မည်
            </p>

            <div className="flex gap-2">
              <button onClick={() => navigate('/admin?tab=listings')} className="btn-primary flex-1 text-sm">Admin Panel တွင် Pending listing များ ကြည့်ရန်</button>
              <button onClick={() => { setPreview(null); setResults(null); setFileName(''); setProgress(0); setCancelled(false); cancelRef.current = false }} className="btn-ghost flex-1 text-sm">ထပ် Import လုပ်မည်</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
