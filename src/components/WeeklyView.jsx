import { mmtParts, MY_MONTHS, MY_WEEKDAYS } from '../lib/myanmarDate'
import { myanmarDateFor, formatMyanmarLunarShort } from '../lib/myanmarCalendar'
import { marketTownIndex, marketTownName, holidayNameFor, TAUNGGYI_INDEX } from '../lib/calendarOverlays'
import { myanmarDayInfoFor, NAGA_LABEL } from '../lib/myanmarAstro'

// Hardcoded English names — the grid is built from local Dates, and
// toLocaleDateString('en-US') is dropped for consistency with the
// Myanmar branch (same pattern as CalendarPage).
const EN_WEEKDAYS_S = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const EN_MONTHS_S = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatTime(iso, lang) {
  const p = mmtParts(iso)
  if (!p) return ''
  const h12 = p.hh % 12 === 0 ? 12 : p.hh % 12
  const mm = String(p.mm).padStart(2, '0')
  if (lang === 'mm') {
    const part = p.hh < 12 ? 'မနက်' : p.hh < 17 ? 'နေ့လယ်' : 'ည'
    return `${part} ${h12}:${mm}`
  }
  return `${h12}:${mm} ${p.hh < 12 ? 'AM' : 'PM'}`
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export default function WeeklyView({ events = [], selected, setSelected, lang = 'mm', overlays = { market: false, myanmar: false, holidays: false, sabbath: false, yatYaza: false, naga: false } }) {
  const anyOverlay = overlays.market || overlays.myanmar || overlays.holidays || overlays.sabbath || overlays.yatYaza || overlays.naga
  const weekStart = new Date(selected)
  weekStart.setDate(selected.getDate() - selected.getDay())

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart)
    d.setDate(weekStart.getDate() + i)
    return d
  })

  // Multi-day events appear on every day in [event_start, event_end].
  // S14 (v9.17): compare MMT date keys, not local-Date instants (same
  // fix as CalendarPage eventsOnDay).
  function eventsOnDay(date) {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const dayKey = (iso) => {
      const p = mmtParts(iso)
      if (!p) return null
      return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
    }
    return events.filter(ev => {
      if (!ev.event_start) return false
      const sKey = dayKey(ev.event_start)
      const eKey = ev.event_end ? dayKey(ev.event_end) : sKey
      if (!sKey || !eKey) return false
      return sKey <= key && key <= eKey
    })
  }

  const today = new Date()

  return (
    <div className="px-4 space-y-2 mb-4">
      {days.map(day => {
        const dayEvents = eventsOnDay(day)
        const isToday = isSameDay(day, today)
        const isSel = isSameDay(day, selected)
        return (
          <div
            key={day.toISOString()}
            onClick={() => setSelected(day)}
            className={'cursor-pointer rounded-2xl p-3 border transition-colors ' + (
              isSel
                ? 'bg-brand-600/15 border-brand-400/40'
                : isToday
                ? 'bg-gold-500/8 border-gold-500/25'
                : 'bg-white/4 border-white/8 hover:bg-white/6'
            )}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className={'text-sm font-display font-bold ' + (
                  isSel ? 'text-white' : isToday ? 'text-gold-400' : 'text-white/70'
                )}>
                  {lang === 'mm' ? MY_WEEKDAYS[day.getDay()] : EN_WEEKDAYS_S[day.getDay()]}
                </span>
                <span className="text-xs text-white/50">
                  {day.getDate()} {lang === 'mm' ? MY_MONTHS[day.getMonth()] : EN_MONTHS_S[day.getMonth()]}
                </span>
                {isToday && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-green-500/20 text-green-400">ယနေ့</span>
                )}
              </div>
              {dayEvents.length > 0 && (
                <span className="text-[10px] bg-brand-600/30 text-brand-300 px-2 py-0.5 rounded-full font-bold">
                  {dayEvents.length}
                </span>
              )}
            </div>
            {anyOverlay && (() => {
              const gy = day.getFullYear()
              const gm = day.getMonth() + 1
              const gd = day.getDate()
              const holiday = overlays.holidays ? holidayNameFor(gy, gm, gd, lang === 'mm') : null
              const segments = []
              if (overlays.market) {
                segments.push(
                  <span key="market">
                    <span className={marketTownIndex(gy, gm, gd) === TAUNGGYI_INDEX ? 'text-gold-400 font-semibold' : ''}>
                      {marketTownName(gy, gm, gd, lang === 'mm')}
                    </span>
                    {lang === 'mm' ? ' ဈေးနေ့' : ' market day'}
                  </span>
                )
              }
              if (overlays.myanmar) {
                segments.push(
                  <span key="myanmar">{formatMyanmarLunarShort(myanmarDateFor(gy, gm, gd), lang === 'mm')}</span>
                )
              }
              if (holiday) {
                segments.push(<span key="holiday" className="text-red-400">{holiday}</span>)
              }
              // v9.49 add-on facts on the same wrapping line.
              const info = (overlays.sabbath || overlays.yatYaza || overlays.naga) ? myanmarDayInfoFor(gy, gm, gd) : null
              if (info && overlays.sabbath && (info.sabbath.isSabbath || info.sabbath.isSabbathEve)) {
                segments.push(
                  <span key="sabbath" className="text-teal-300">
                    {info.sabbath.isSabbath ? (lang === 'mm' ? 'ဥပုသ်နေ့' : 'Sabbath day') : (lang === 'mm' ? 'အဖိတ်နေ့' : 'Sabbath eve')}
                  </span>
                )
              }
              if (info && overlays.yatYaza) {
                if (info.astro.yatYaza) segments.push(<span key="yaza" className="text-emerald-400">{lang === 'mm' ? 'ရက်ရာဇာ' : 'Yat Yaza'}</span>)
                if (info.astro.pyathada === 'full') segments.push(<span key="pyathada" className="text-rose-400">{lang === 'mm' ? 'ပြဿဒါး' : 'Pyathada'}</span>)
                if (info.astro.pyathada === 'afternoon') segments.push(<span key="pyathada-pm" className="text-rose-400">{lang === 'mm' ? 'မွန်းလွဲ ပြဿဒါး' : 'Pyathada (afternoon only)'}</span>)
              }
              if (info && overlays.naga) {
                segments.push(
                  <span key="naga" className="text-sky-300">
                    {(lang === 'mm' ? 'နဂါးခေါင်း ' : 'Naga head ') + `${NAGA_LABEL[info.naga].arrow} ${lang === 'mm' ? NAGA_LABEL[info.naga].my : NAGA_LABEL[info.naga].en}`}
                  </span>
                )
              }
              if (segments.length === 0) return null
              return (
                <p className="text-[10px] text-white/60 mb-1.5 flex flex-wrap gap-x-1">
                  {segments.map((seg, si) => (
                    <span key={si} className="flex gap-x-1">
                      {si > 0 && <span>·</span>}
                      {seg}
                    </span>
                  ))}
                </p>
              )
            })()}
            {dayEvents.length === 0 ? (
              <p className="text-[10px] text-white/60 font-myanmar">
                {lang === 'mm' ? 'Event မရှိ' : 'No events'}
              </p>
            ) : (
              <div className="space-y-1">
                {dayEvents.map(ev => (
                  <div key={ev.id} className="flex items-start gap-2 py-0.5">
                    <span className="w-1 h-1 rounded-full bg-brand-400 mt-1.5 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-white/80 truncate font-myanmar">
                        {lang === 'mm' ? (ev.title_mm || ev.title) : ev.title}
                      </p>
                      {ev.event_start && (
                        <p className="text-[9px] text-white/60 font-mono truncate">
                          {formatTime(ev.event_start, lang)}
                          {ev.event_location && ' · ' + ev.event_location}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
