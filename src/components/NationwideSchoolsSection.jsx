import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { GraduationCap, Search, X, SlidersHorizontal, ChevronRight } from 'lucide-react'
import InfoTip from './InfoTip'
import { LeftRailSlot } from './DesktopRails'
import {
  CURRICULA, CLOSED_ALL, regionsForState, levelsForState,
  PAGE_SIZE, EMPTY_FILTERS, filterSchools, townshipsForRegion,
  withRegion, withTab, withCurriculum, activeFilterCount,
  filtersFromParams, paramsFromFilters,
} from '../lib/nationwideSchools'
import { baseFiltersForGroup } from '../lib/educationGroups'
import { listingIdForSchool, listingPath } from '../lib/educationMerge'

// v9.47: နိုင်ငံတစ်ဝန်း ကျောင်းစာရင်း — static bundled dataset (see
// data/nationwideSchools.data.js header); no Supabase table.
// Approved sets per curriculum (အစိုးရသင်ရိုး 1,747 /
// နိုင်ငံတကာသင်ရိုး 269) plus ONE combined closed tab (ပိတ်သိမ်း 2 +
// ပိတ်သိမ်းခွင့်ပြု 2 = 4) — closed schools are never mixed into
// either approved set. Phone: single column, filters collapsed behind one
// စစ်ထုတ်ရန် button. >=768: filters move to the left rail
// (LeftRailSlot, 'two' shell variant), centre list capped by shell.
// v9.48: extracted from NationwideSchoolsPage so the same list can
// live UNDER the Education category in DirectoryPage (user order
// 2026-12-15 — schools belong with the other businesses there, no
// standalone sidebar entry). The dataset chunk stays lazy: both
// mounts load this component through a dynamic import.
// syncUrl: standalone page keeps filter state in URL params
// (shareable, back-safe); embedded in DirectoryPage the URL belongs
// to the directory (cat/level/schools), so filters stay local.

// Source labelled per dataset: each curriculum carries its own ⓘ text.
const INFO_TEXT_NATIONAL =
  'အစိုးရသင်ရိုး စာရင်း အရင်းအမြစ်: MSSK Facebook စာမျက်နှာ ၂၀၂၆-၁၂-၁၄ တွင် တင်ထားသော ' +
  'ပညာရေးဝန်ကြီးဌာန၏ ၂၀၂၆–၂၀၂၇ ပညာသင်နှစ် ခွင့်ပြုချက်ရ ' +
  'ကိုယ်ပိုင်ကျောင်းစာရင်း (ဓာတ်ပုံ ၇၆ ပုံ) ကို ကူးယူထားခြင်း ဖြစ်သည်။ ' +
  'စာရင်း ပြည့်စုံမှုအပေါ် မှတ်ချက်များတွင် အငြင်းပွားမှုရှိသည် — ' +
  'ကျောင်းအချို့ မပါဝင်နိုင်ပါ။ ပိတ်သိမ်း tab ရှိ ကျောင်းများမှာ ' +
  'စာရင်းတွင် ပိတ်သိမ်းဟု မှတ်ထားသော ကျောင်းများဖြစ်ပြီး ' +
  'ပိတ်သိမ်းခံရသော ကျောင်းအားလုံး ပါဝင်ချင်မှ ပါဝင်မည်။'

const INFO_TEXT_INTERNATIONAL =
  'နိုင်ငံတကာသင်ရိုး စာရင်း အရင်းအမြစ်: ပညာရေးဝန်ကြီးဌာန moe.gov.mm ' +
  'ဝက်ဘ်ဆိုက် (၂၀၂၆-၁၂-၁၅ တွင် ရယူထားသည်) မှ ၂၀၂၆–၂၀၂၇ ' +
  'ပညာသင်နှစ် ပုဂ္ဂလိကကျောင်းမှတ်ပုံတင်ခွင့်ပြုထားသည့် ' +
  'နိုင်ငံတကာသင်ရိုးသင် ပုဂ္ဂလိကကျောင်းများစာရင်း ဖြစ်သည်။ ' +
  'ဝက်ဘ်ဆိုက်တွင် ဖော်ပြထားသည့်အတိုင်း ကူးယူထားပြီး ' +
  'စာလုံးပေါင်းအမှားများအပါအဝင် ပြင်ဆင်ထားခြင်း မရှိပါ။ ' +
  'တိုင်း/ပြည်နယ် အမည်များသည် အရင်းအမြစ်အလိုက် ကွဲပြားနိုင်သည်။'

export default function NationwideSchoolsSection({ syncUrl = false, group = null, lang = 'mm' }) {
  // v9.50: group locks this list to ONE level / International /
  // closed set (Education picker rows). No tabs, no level dropdown,
  // clear keeps the lock. Standalone page (group=null) unchanged.
  const groupBase = baseFiltersForGroup(group)
  const [searchParams, setSearchParams] = useSearchParams()
  const [filters, setFilters] = useState(() =>
    groupBase ? { ...groupBase } : syncUrl ? filtersFromParams(searchParams) : { ...EMPTY_FILTERS })
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [shown, setShown] = useState(PAGE_SIZE)

  // Filter state in URL params (shareable, back-safe), replace:true
  // so typing in search does not flood history (DirectoryPage precedent).
  // Embedded (syncUrl=false): the URL is DirectoryPage's — writing
  // filter params here would clobber cat/level, so stay local.
  useEffect(() => {
    if (!syncUrl) return
    const next = paramsFromFilters(filters)
    const current = Object.fromEntries(searchParams.entries())
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      setSearchParams(next, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, syncUrl])

  useEffect(() => { setShown(PAGE_SIZE) }, [filters])

  const results = useMemo(() => filterSchools(filters), [filters])
  const townships = useMemo(
    () => townshipsForRegion(filters.tab, filters.region, filters.curriculum),
    [filters.tab, filters.region, filters.curriculum],
  )
  const closedCount = CLOSED_ALL.length
  const activeCount = group ? [filters.region, filters.township].filter(Boolean).length : activeFilterCount(filters)
  const isClosed = filters.tab === 'closed'

  const clearAll = () => setFilters(groupBase ? { ...groupBase } : { ...EMPTY_FILTERS })

  const selectClass =
    'input-dark w-full min-w-0 rounded-xl px-3 py-2.5 text-sm font-myanmar'
  const labelClass = 'block text-xs font-bold text-white/60 font-myanmar mb-1'

  return (
    <div className="px-4 pt-4 pb-8 min-w-0">
      <div className="flex items-center gap-2 min-w-0">
        <GraduationCap size={22} className="text-brand-300 flex-shrink-0" />
        <h1 className="font-display font-bold text-xl text-white font-myanmar truncate">
          {group ? (lang === 'mm' ? group.mm : group.en) : 'နိုင်ငံတစ်ဝန်း ကျောင်းစာရင်း'}
        </h1>
        <InfoTip
          lang="mm"
          text={isClosed
            ? `${INFO_TEXT_NATIONAL} ${INFO_TEXT_INTERNATIONAL}`
            : filters.curriculum === 'international' ? INFO_TEXT_INTERNATIONAL : INFO_TEXT_NATIONAL}
        />
      </div>
      <p className="text-xs text-white/60 mt-1 font-myanmar">
        ၂၀၂၆–၂၀၂၇ ပညာသင်နှစ် ခွင့်ပြုချက်ရ ကိုယ်ပိုင်ကျောင်းများ
      </p>

      {/* Search: name / address / township */}
      <div className="relative mt-3">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
        <input
          type="search"
          value={filters.q}
          onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
          placeholder="ကျောင်းအမည်၊ လိပ်စာ၊ မြို့နယ် ရှာရန်"
          aria-label="ကျောင်းရှာရန်"
          className="input-dark w-full min-w-0 rounded-xl pl-9 pr-9 py-2.5 text-sm font-myanmar"
        />
        {filters.q && (
          <button
            type="button"
            aria-label="ရှာထားတာ ဖျက်ရန်"
            onClick={() => setFilters((f) => ({ ...f, q: '' }))}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/8 flex items-center justify-center text-white/60"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Tabs: approved per curriculum + one combined closed tab */}
      {!group && (
      <div className="flex gap-2 mt-3" role="tablist" aria-label="ကျောင်းအမျိုးအစား">
        {CURRICULA.map((c) => {
          const active = !isClosed && filters.curriculum === c.id
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilters((f) => withCurriculum(f, c.id))}
              className={`flex-1 min-w-0 px-2 py-2.5 rounded-xl text-[13px] leading-snug font-bold font-myanmar transition-colors ${
                active
                  ? 'bg-brand-600/60 text-brand-100 border border-brand-400/40'
                  : 'bg-white/5 text-white/50 border border-white/10'
              }`}
            >
              {c.label} ({c.dataset.approved.length.toLocaleString('en-US')})
            </button>
          )
        })}
        <button
          type="button"
          role="tab"
          aria-selected={isClosed}
          onClick={() => setFilters((f) => withTab(f, 'closed'))}
          className={`flex-1 min-w-0 px-2 py-2.5 rounded-xl text-[13px] leading-snug font-bold font-myanmar transition-colors ${
            isClosed
              ? 'bg-red-600/50 text-red-100 border border-red-400/40'
              : 'bg-white/5 text-white/50 border border-white/10'
          }`}
        >
          ပိတ်သိမ်း ({closedCount.toLocaleString('en-US')})
        </button>
      </div>
      )}

      {/* Phone-only filter toggle; >=768 the panel lives in the rail */}
      <button
        type="button"
        aria-expanded={filtersOpen}
        onClick={() => setFiltersOpen((v) => !v)}
        className="md:hidden mt-3 w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm font-bold text-white/80 font-myanmar"
      >
        <SlidersHorizontal size={15} />
        စစ်ထုတ်ရန်{activeCount > 0 ? ` (${activeCount})` : ''}
      </button>

      <LeftRailSlot>
        <div className={`${filtersOpen ? 'block' : 'hidden'} md:block mt-3 md:mt-0 space-y-3`}>
          <p className="hidden md:block font-display font-bold text-sm text-white font-myanmar">
            စစ်ထုတ်ရန်
          </p>
          <div>
            <label htmlFor="nw-region" className={labelClass}>တိုင်း/ပြည်နယ်</label>
            <select
              id="nw-region"
              value={filters.region}
              onChange={(e) => setFilters((f) => withRegion(f, e.target.value))}
              className={selectClass}
            >
              <option value="">အားလုံး</option>
              {regionsForState(filters).map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="nw-township" className={labelClass}>မြို့နယ်</label>
            <select
              id="nw-township"
              value={filters.township}
              disabled={!filters.region}
              onChange={(e) => setFilters((f) => ({ ...f, township: e.target.value }))}
              className={`${selectClass} disabled:opacity-40`}
            >
              <option value="">အားလုံး</option>
              {townships.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          {!group && (
          <div>
            <label htmlFor="nw-level" className={labelClass}>ကျောင်းအဆင့်</label>
            <select
              id="nw-level"
              value={filters.level}
              onChange={(e) => setFilters((f) => ({ ...f, level: e.target.value }))}
              className={selectClass}
            >
              <option value="">အားလုံး</option>
              {levelsForState(filters).map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
          )}
          {(activeCount > 0 || filters.q || (!group && (isClosed || filters.curriculum !== 'national'))) && (
            <button
              type="button"
              onClick={clearAll}
              className="w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm font-bold text-white/80 font-myanmar"
            >
              အားလုံး ပြန်ရှင်းရန်
            </button>
          )}
        </div>
      </LeftRailSlot>

      <p className="text-xs text-white/60 mt-3 font-myanmar" aria-live="polite">
        ရလဒ် {results.length.toLocaleString('en-US')} ကျောင်း
      </p>

      {results.length === 0 ? (
        <div className="card-dark rounded-2xl p-5 mt-3 text-center">
          <p className="text-sm text-white/70 font-myanmar">
            ရှာနေသော ကျောင်း မတွေ့ပါ
          </p>
          <button
            type="button"
            onClick={clearAll}
            className="mt-3 px-4 py-2.5 rounded-xl bg-brand-600/60 border border-brand-400/40 text-sm font-bold text-brand-100 font-myanmar"
          >
            အားလုံး ပြန်ရှင်းရန်
          </button>
        </div>
      ) : (
        <div className="space-y-2 mt-3">
          {results.slice(0, shown).map((s) => (
            <article key={`${s.curriculum}-${s.serial}`} className="card-dark rounded-2xl px-3.5 py-3 min-w-0">
              <div className="flex items-start gap-2 min-w-0">
                <h2 className="flex-1 min-w-0 font-display font-bold text-[15px] text-white font-myanmar break-words">
                  {s.school_name}
                </h2>
                <span className="flex-shrink-0 text-[10px] text-white/40 mt-0.5">
                  #{s.serial}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span className="px-2 py-0.5 rounded-full bg-brand-600/30 border border-brand-400/30 text-[11px] font-bold text-brand-200 font-myanmar">
                  {s.level_printed}
                </span>
                <span className="text-[11px] text-white/50 font-myanmar">
                  {s.grades_printed}
                </span>
                {isClosed && (
                  <>
                    <span className="px-2 py-0.5 rounded-full bg-red-600/40 border border-red-400/40 text-[11px] font-bold text-red-100 font-myanmar">
                      {s.status}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/8 border border-white/15 text-[11px] font-bold text-white/70 font-myanmar">
                      {s.curriculum}
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-white/70 mt-1.5 font-myanmar break-words">
                {s.township} · {s.region}
              </p>
              <p className="text-xs text-white/50 mt-0.5 font-myanmar break-words leading-relaxed">
                {s.address}
              </p>
              {s.note && s.note !== s.status && (
                <p className="text-[11px] text-amber-300/80 mt-1 font-myanmar break-words">
                  မှတ်ချက်: {s.note}
                </p>
              )}
              {/* v9.51: this school also has a real directory listing
                  (audited duplicate, lib/educationMerge.js) — ONE card
                  here, with the way through to the live listing page
                  where the phone number etc. are. Never a second card. */}
              {listingIdForSchool(s) && (
                <Link
                  to={listingPath(listingIdForSchool(s))}
                  data-listing-link={listingIdForSchool(s)}
                  className="mt-2 flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-brand-600/40 border border-brand-400/40 text-[13px] font-bold text-brand-100 font-myanmar"
                >
                  {lang === 'mm' ? 'လုပ်ငန်းစာမျက်နှာ ကြည့်ရန်' : 'View business page'}
                  <ChevronRight size={15} className="flex-shrink-0" />
                </Link>
              )}
            </article>
          ))}
        </div>
      )}

      {shown < results.length && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE_SIZE)}
          className="mt-3 w-full px-3 py-3 rounded-xl bg-white/5 border border-white/10 text-sm font-bold text-white/80 font-myanmar"
        >
          နောက်ထပ် ပြရန် ({Math.min(shown, results.length).toLocaleString('en-US')} / {results.length.toLocaleString('en-US')})
        </button>
      )}
    </div>
  )
}
