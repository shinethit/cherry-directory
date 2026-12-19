// v9.52 admin card (Categories tab, isAdmin only): preview the audited
// reclassification against live data, apply it with one tap, or undo it.
// See lib/reclassification952.js for the CAS/idempotency rules.
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { confirmDialog } from '../lib/confirmDialog'
import { useAuditLog } from '../hooks/useAuditLog'
import { invalidateCategoryQueries, queryClient } from '../lib/queryClient'
import { fetchReclassificationPreview, ensureNewCategories, writeCategoryMoves, applyRows, undoRows } from '../lib/reclassification952'
import { PLAN_952_META, NEW_CATEGORIES_952 } from '../lib/reclassification952Plan'

function invalidateAll() {
  invalidateCategoryQueries()
  queryClient.invalidateQueries({ queryKey: ['listings'] })
  queryClient.invalidateQueries({ queryKey: ['home'] })
}

export default function AdminReclassification952() {
  const { log } = useAuditLog()
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState('')
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [showList, setShowList] = useState(false)
  const cancelRef = useRef(false)

  async function load() {
    setBusy('loading'); setError('')
    try { setPreview(await fetchReclassificationPreview(supabase)) }
    catch (e) { setError(e?.message || String(e)) }
    finally { setBusy('') }
  }
  useEffect(() => { load() }, []) // eslint-disable-line

  async function run(direction) {
    if (!preview || busy) return
    const isUndo = direction === 'undo'
    const n = isUndo ? preview.counts.already : preview.counts.ready
    if (!n) return
    const ok = await confirmDialog({
      message: isUndo
        ? `ရွှေ့ထားသော လုပ်ငန်း ${n} ခုကို မူလကဏ္ဍသို့ ပြန်ထားမလား?\nအသစ်ဖန်တီးထားသော အမျိုးအစားများ ကျန်ရစ်မည် (မဖျက်ပါ)။`
        : `လုပ်ငန်း ${n} ခုကို ကဏ္ဍမှန်သို့ ရွှေ့မလား?\nအမျိုးအစားအသစ် ${preview.categoriesToCreate.length} ခု ဖန်တီးမည်။ ပြီးပြီးသား ${preview.counts.already} · ပြောင်းပြီးသား ${preview.counts.changed} · မရှိ ${preview.counts.missing} ကို မထိပါ။`,
      confirmText: isUndo ? 'ပြန်ထားမည်' : 'ရွှေ့မည်',
    })
    if (!ok) return
    cancelRef.current = false
    setBusy(direction); setError(''); setResult(null); setProgress({ done: 0, total: n })
    try {
      let rows
      let created = []
      if (isUndo) rows = undoRows(preview)
      else {
        const ensured = await ensureNewCategories(supabase, preview.categories, preview.categoriesToCreate)
        created = ensured.created
        rows = applyRows(preview, ensured.ids)
      }
      const res = await writeCategoryMoves(supabase, rows, {
        onProgress: (done, total) => setProgress({ done, total }),
        isCancelled: () => cancelRef.current, log,
        action: isUndo ? 'reclassify_952_undo' : 'reclassify_952',
      })
      setResult({ direction, created, succeeded: res.succeeded.length, failed: res.failed, cancelled: res.cancelled })
      invalidateAll()
      setPreview(await fetchReclassificationPreview(supabase))
    } catch (e) { setError(e?.message || String(e)) }
    finally { setBusy(''); setProgress(null) }
  }

  const c = preview?.counts
  return (
    <div className="mx-4 mb-4 card-dark rounded-2xl border border-brand-400/30 p-4 space-y-3" data-testid="reclass952">
      <h3 className="text-sm font-bold text-white font-myanmar">🗂️ လုပ်ငန်းများ ကဏ္ဍမှန် ပြန်ခွဲခြင်း (9.52)</h3>
      <p className="text-xs text-white/60 font-myanmar leading-relaxed">
        စစ်ဆေးပြီး လုပ်ငန်း {PLAN_952_META.total} ခု (ရှိပြီးသား ကဏ္ဍသို့ {PLAN_952_META.existing} · အမျိုးအစားအသစ် {NEW_CATEGORIES_952.length} ခုသို့ {PLAN_952_META.assignments}၊
        အဲဒီအထဲ OSM အမျိုးအစား သက်သေတစ်ခုတည်း {PLAN_952_META.osmTypeOnly} ခု ပါဝင်သည်)။
        မရှင်းသော {PLAN_952_META.ambiguousExcluded} ခုနှင့် စက်သုံးဆီဆိုင် {PLAN_952_META.fuelExcluded} ခုကို မထိပါ။ ဘာမှ မဖျက်ပါ။
      </p>
      {busy === 'loading' && <p className="text-xs text-white/50 font-myanmar">လက်ရှိ အခြေအနေကို စစ်နေသည်…</p>}
      {error && <p className="text-xs text-red-400 break-words" data-testid="reclass952-error">{error}</p>}
      {c && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center" data-testid="reclass952-counts">
            {[['ရွှေ့ရန် အသင့်', c.ready], ['ပြီးပြီးသား', c.already], ['ပြောင်းပြီးသား (မထိ)', c.changed],
              ['မရှိတော့', c.missing], ['ဦးတည်ရာ မရှိ', c['target-missing']]].map(([label, v]) => (
              <div key={label} className="rounded-xl bg-white/5 border border-white/10 px-2 py-2 min-w-0">
                <p className="text-base font-bold text-white">{v}</p>
                <p className="text-[10px] text-white/50 font-myanmar break-words">{label}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-white/60 font-myanmar" data-testid="reclass952-create">
            ဖန်တီးရမည့် အမျိုးအစားအသစ်: {preview.categoriesToCreate.length
              ? preview.categoriesToCreate.map((d) => `${d.label} (${d.planned})`).join(' · ') : 'မရှိ (ရှိပြီးသား)'}
          </p>
          <details className="text-xs text-white/70">
            <summary className="cursor-pointer font-myanmar py-1">ကဏ္ဍအလိုက် အနှစ်ချုပ် ({preview.sectors.length})</summary>
            <ul className="mt-1 space-y-1" data-testid="reclass952-sectors">
              {preview.sectors.map((s) => (
                <li key={s.label} className="flex justify-between gap-2 min-w-0">
                  <span className="font-myanmar break-words min-w-0">{s.label}</span>
                  <span className="flex-shrink-0 text-white/50">{s.ready}/{s.total}</span>
                </li>
              ))}
            </ul>
          </details>
          <button type="button" className="text-xs text-brand-300 font-myanmar py-1" onClick={() => setShowList(!showList)}>
            {showList ? 'စာရင်း ပိတ်မည်' : `လုပ်ငန်းစာရင်း အပြည့်အစုံ (${c.total}) ကြည့်မည်`}
          </button>
          {showList && (
            <ul className="max-h-80 overflow-y-auto text-xs text-white/70 space-y-1" data-testid="reclass952-list">
              {preview.items.map((i) => (
                <li key={i.entry.id} className="break-words font-myanmar">
                  {i.entry.name} — {i.entry.fromLabel} → {i.entry.toLabel}
                  {i.entry.confidence === 'osm_type_only' ? ' (OSM)' : ''} · {i.status}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {progress && (
        <div data-testid="reclass952-progress">
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-brand-400" style={{ width: `${progress.total ? Math.round(progress.done / progress.total * 100) : 0}%` }} />
          </div>
          <p className="text-xs text-white/60 mt-1">{progress.done} / {progress.total}</p>
        </div>
      )}
      {result && (
        <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-white/80 font-myanmar space-y-1" data-testid="reclass952-result">
          <p>{result.direction === 'undo' ? 'ပြန်ထားပြီးပါပြီ' : 'ရွှေ့ပြီးပါပြီ'} — အောင်မြင် {result.succeeded} · မအောင်မြင် {result.failed.length}
            {result.created.length ? ` · အမျိုးအစားအသစ် ${result.created.length} ခု ဖန်တီးပြီး` : ''}
            {result.cancelled ? ' · ရပ်ထားသည် (ပြန်နှိပ်ရင် ကျန်တာ ဆက်လုပ်မည်)' : ''}</p>
          {result.direction === 'undo' && <p>အသစ်ဖန်တီးထားသော အမျိုးအစားများ ကျန်ရစ်ပါသည် (မဖျက်ပါ)။</p>}
          {result.failed.slice(0, 20).map((f) => (
            <p key={f.row.entry.id} className="text-red-400 break-words">{f.row.entry.name}: {f.error}</p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" data-testid="reclass952-apply" disabled={!c?.ready || !!busy}
          onClick={() => run('apply')} className="btn-primary text-xs px-4 py-2.5 disabled:opacity-40 font-myanmar">
          ကဏ္ဍမှန်သို့ ရွှေ့မည်{c ? ` (${c.ready})` : ''}
        </button>
        <button type="button" data-testid="reclass952-undo" disabled={!c?.already || !!busy}
          onClick={() => run('undo')} className="text-xs px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/70 disabled:opacity-40 font-myanmar">
          ပြန်ထားမည် (Undo){c ? ` (${c.already})` : ''}
        </button>
        {busy && busy !== 'loading' && (
          <button type="button" data-testid="reclass952-cancel" onClick={() => { cancelRef.current = true }}
            className="text-xs px-4 py-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 font-myanmar">ရပ်မည်</button>
        )}
        <button type="button" disabled={!!busy} onClick={load}
          className="text-xs px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/70 disabled:opacity-40 font-myanmar">ပြန်စစ်မည်</button>
      </div>
    </div>
  )
}
