import { useMemo, useState } from 'react'
import { CalendarDays, ExternalLink, GraduationCap, MapPin, Search, X } from 'lucide-react'
import { PRIVATE_COLLEGES, PRIVATE_COLLEGES_RETRIEVED, PRIVATE_COLLEGES_SOURCE_URL } from '../data/privateColleges'
import { collegeTownships, filterPrivateColleges } from '../lib/privateColleges'

// v9.50: ပုဂ္ဂလိက ကောလိပ်များ under Education — exact SSSPS data
// (72, ministry list), search + township dropdown, full approved
// period, visible source note. Lazy chunk only; no horizontal scroll.
const TOWNSHIPS = collegeTownships(PRIVATE_COLLEGES)

export default function PrivateCollegesSection({ lang = 'mm' }) {
  const [query, setQuery] = useState('')
  const [township, setTownship] = useState('')
  const results = useMemo(() => filterPrivateColleges(PRIVATE_COLLEGES, query, township), [query, township])
  return (
    <div className="px-4 pt-4 pb-8 min-w-0" data-testid="colleges-section">
      <div className="flex items-center gap-2 min-w-0">
        <GraduationCap size={22} className="text-brand-300 flex-shrink-0" />
        <h1 className="font-display font-bold text-xl text-white font-myanmar truncate">
          {lang === 'mm' ? 'ပုဂ္ဂလိက ကောလိပ်များ' : 'Private colleges'}
        </h1>
      </div>
      <div className="relative mt-3">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="ကောလိပ်အမည်၊ လိပ်စာ၊ မြို့နယ် ရှာရန်" aria-label="ကောလိပ်ရှာရန်"
          className="input-dark w-full min-w-0 rounded-xl pl-9 pr-9 py-2.5 text-sm font-myanmar" />
        {query && (
          <button type="button" aria-label="ရှာထားတာ ဖျက်ရန်" onClick={() => setQuery('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/8 flex items-center justify-center text-white/60">
            <X size={14} />
          </button>
        )}
      </div>
      <label htmlFor="colleges-township" className="block text-xs font-bold text-white/60 font-myanmar mt-3 mb-1">မြို့နယ်</label>
      <select id="colleges-township" value={township} onChange={(e) => setTownship(e.target.value)}
        className="input-dark w-full min-w-0 rounded-xl px-3 py-2.5 text-sm font-myanmar">
        <option value="">မြို့နယ် အားလုံး</option>
        {TOWNSHIPS.map(({ township: t, count }) => <option key={t} value={t}>{t} ({count})</option>)}
      </select>
      <p className="text-xs text-white/60 mt-3 font-myanmar" aria-live="polite">ရလဒ် {results.length} ကောလိပ်</p>
      {results.length === 0 ? (
        <div className="card-dark rounded-2xl p-5 mt-3 text-center">
          <p className="text-sm text-white/70 font-myanmar">ကိုက်ညီသော ကောလိပ် မတွေ့ပါ</p>
          <button type="button" onClick={() => { setQuery(''); setTownship('') }}
            className="mt-3 px-4 py-2.5 rounded-xl bg-brand-600/60 border border-brand-400/40 text-sm font-bold text-brand-100 font-myanmar">အားလုံး ပြန်ရှင်းရန်</button>
        </div>
      ) : (
        <div className="space-y-2 mt-3">
          {results.map((c) => (
            <article key={c.serial} data-college-row="" className="card-dark rounded-2xl px-3.5 py-3 min-w-0">
              <div className="flex items-start gap-2 min-w-0">
                <h2 className="flex-1 min-w-0 font-display font-bold text-[15px] text-white break-words">{c.name}</h2>
                <span className="flex-shrink-0 text-[10px] text-white/40 mt-0.5">#{c.serial}</span>
              </div>
              <p className="text-xs text-white/60 mt-1 font-myanmar break-words flex gap-1">
                <MapPin size={13} className="mt-0.5 flex-shrink-0" /><span className="min-w-0">{c.address}</span>
              </p>
              <p className="text-xs text-brand-200 mt-1 font-myanmar break-words flex gap-1">
                <CalendarDays size={13} className="mt-0.5 flex-shrink-0" />
                <span className="min-w-0">ဖွင့်လှစ်ခွင့်ပြုသည့် ကာလ — {c.period}</span>
              </p>
            </article>
          ))}
        </div>
      )}
      <div className="card-dark rounded-2xl px-3.5 py-3 mt-3 text-xs text-white/60 font-myanmar break-words space-y-1">
        <p>မူရင်း — ပညာရေးဝန်ကြီးဌာန (moe.gov.mm) ၏ “ပုဂ္ဂလိကကောလိပ်များစာရင်း”၊ {PRIVATE_COLLEGES_RETRIEVED} တွင် ရယူထားပါသည်။ ဝန်ကြီးဌာန စာမျက်နှာတွင် ပြင်ဆင်သည့်ရက် မပြထားပါ။</p>
        <p>ဖွင့်လှစ်ခွင့်ပြုသည့် ကာလကို ဝန်ကြီးဌာန စာမျက်နှာတွင် ပြထားသည့်အတိုင်း အပြည့်အစုံ ပြထားပါသည် — ကောလိပ်တစ်ခုချင်းကို သက်တမ်းကုန်/မကုန် မသတ်မှတ်ထားပါ။</p>
        <a href={PRIVATE_COLLEGES_SOURCE_URL} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-bold text-brand-300 break-all">
          <ExternalLink size={13} className="flex-shrink-0" />{PRIVATE_COLLEGES_SOURCE_URL}
        </a>
      </div>
    </div>
  )
}
