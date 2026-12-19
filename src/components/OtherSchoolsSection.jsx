import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { GraduationCap, Search, X, ChevronRight } from 'lucide-react'
import InfoTip from './InfoTip'
import { filterOtherSchools, listingPath } from '../lib/educationMerge'

// v9.51: အခြားကျောင်းများ — the audited real listings under
// Education that are in neither ministry list (see
// lib/educationMerge.js for the audit and the staleness limit).
// Each card is the real listing: tap it and the live listing page
// opens (phone, map, hours are always current there). No level is
// guessed for these schools, and this list never mixes with the
// ministry counts. Lazy chunk, same as the other school sections,
// and it imports no dataset.
export default function OtherSchoolsSection({ lang = 'mm' }) {
  const [q, setQ] = useState('')
  const results = useMemo(() => filterOtherSchools(q), [q])
  const mm = lang === 'mm'

  return (
    <div className="px-4 pt-4 pb-8 min-w-0">
      <div className="flex items-center gap-2 min-w-0">
        <GraduationCap size={22} className="text-brand-300 flex-shrink-0" />
        <h1 className="font-display font-bold text-xl text-white font-myanmar truncate">
          {mm ? 'အခြားကျောင်းများ' : 'Other schools'}
        </h1>
        <InfoTip
          lang="mm"
          text="ပညာရေးဝန်ကြီးဌာန စာရင်းနှစ်ခုစလုံးတွင် မပါသော ကျောင်းများ ဖြစ်သည်။ အဆင့်ကို မှန်းဆ မသတ်မှတ်ထားပါ။ ကျောင်းတစ်ခုကို နှိပ်ရင် လုပ်ငန်းစာမျက်နှာ အစစ် ပွင့်မည် — ဖုန်းနံပါတ်နှင့် အချက်အလက်များ ထိုနေရာတွင် အမြဲ နောက်ဆုံးအတိုင်း ရှိသည်။"
        />
      </div>

      <div className="relative mt-3">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={mm ? 'ကျောင်းအမည်၊ မြို့ ရှာရန်' : 'Search by school name or city'}
          aria-label={mm ? 'ကျောင်းရှာရန်' : 'Search schools'}
          className="input-dark w-full min-w-0 rounded-xl pl-9 pr-9 py-2.5 text-sm font-myanmar"
        />
        {q && (
          <button
            type="button"
            aria-label={mm ? 'ရှာထားတာ ဖျက်ရန်' : 'Clear search'}
            onClick={() => setQ('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/8 flex items-center justify-center text-white/60"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <p className="text-xs text-white/60 mt-3 font-myanmar" aria-live="polite">
        {mm ? `ရလဒ် ${results.length} ကျောင်း` : `${results.length} schools`}
      </p>

      {results.length === 0 ? (
        <div className="card-dark rounded-2xl p-5 mt-3 text-center">
          <p className="text-sm text-white/70 font-myanmar">
            {mm ? 'ရှာနေသော ကျောင်း မတွေ့ပါ' : 'No school found'}
          </p>
          <button
            type="button"
            onClick={() => setQ('')}
            className="mt-3 px-4 py-2.5 rounded-xl bg-brand-600/60 border border-brand-400/40 text-sm font-bold text-brand-100 font-myanmar"
          >
            {mm ? 'အားလုံး ပြန်ရှင်းရန်' : 'Clear all'}
          </button>
        </div>
      ) : (
        <div className="space-y-2 mt-3">
          {results.map((s) => (
            <Link
              key={s.id}
              to={listingPath(s.id)}
              data-other-school={s.id}
              className="flex items-center gap-2 card-dark rounded-2xl px-3.5 py-3 min-w-0 hover:bg-white/8 transition-colors"
            >
              <div className="flex-1 min-w-0">
                <h2 className="font-display font-bold text-[15px] text-white font-myanmar break-words">
                  {s.name}
                </h2>
                <p className="text-xs text-white/70 mt-1 font-myanmar break-words">{s.city}</p>
                {s.address && (
                  <p className="text-xs text-white/50 mt-0.5 font-myanmar break-words leading-relaxed">
                    {s.address}
                  </p>
                )}
              </div>
              <ChevronRight size={18} className="text-white/30 flex-shrink-0" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
