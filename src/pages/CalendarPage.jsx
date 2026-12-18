import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { ChevronLeft, ChevronRight, MapPin, Clock, CheckCircle, Star, Plus, Edit3, LayoutGrid, List, Store, Moon, Flag, Flower2, Compass } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { withTimeout } from '../lib/withTimeout'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { useAppConfig } from '../contexts/AppConfigContext'
import { useSEO } from '../hooks/useSEO'
import { getOptimizedUrl } from '../lib/cloudinary'
import { getCountdown } from '../lib/countdown'
import { mmtParts, formatMyanmarDate, toMyanmarDigits } from '../lib/myanmarDate'
import { safeGet, safeSet } from '../lib/safeStorage'
import { myanmarDateFor, formatMyanmarLunarDate, myanmarMonthSubtitle } from '../lib/myanmarCalendar'
import { marketTownIndex, marketTownName, marketTownPanelName, holidayNameFor, TAUNGGYI_INDEX, parseCalendarOverlays } from '../lib/calendarOverlays'
import { myanmarDayInfoFor, NAGA_LABEL } from '../lib/myanmarAstro'
import InfoTip from '../components/InfoTip'
import { showError, showSuccess } from '../lib/toast'
import WeeklyView from '../components/WeeklyView'
import { RightRailSlot } from '../components/DesktopRails'

// Myanmar month names
const MM_MONTHS = ['ဇန်နဝါရီ','ဖေဖော်ဝါရီ','မတ်','ဧပြီ','မေ','ဇွန်','ဇူလိုင်','သြဂုတ်','စက်တင်ဘာ','အောက်တိုဘာ','နိုဝင်ဘာ','ဒီဇင်ဘာ']
const EN_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']
const EN_MONTHS_S = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const EN_WEEKDAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
const MM_DAYS   = ['တ','လ','အ','ဗ','က','သ','နွ']
const EN_DAYS   = ['Su','Mo','Tu','We','Th','Fr','Sa']

// v9.45 calendar overlays, v9.49 six tap chips: market / Myanmar
// calendar / public holidays / ဥပုသ် ON by default, the two
// traditional-belief chips (ရက်ရာဇာ/ပြဿဒါး, နဂါးခေါင်း) OFF.
// Persisted per-device via safeStorage (works logged out); a stored
// 9.45 three-key value keeps its choices (parseCalendarOverlays).
function loadOverlays() {
  return parseCalendarOverlays(safeGet('cd_cal_overlays'))
}

// v9.49: labels for the add-on facts, one place for cells, aria
// labels and the selected-day panel.
function sabbathLabelFor(info, lang) {
  if (!info) return null
  if (info.sabbath.isSabbath) return lang === 'mm' ? 'ဥပုသ်နေ့' : 'Sabbath day'
  if (info.sabbath.isSabbathEve) return lang === 'mm' ? 'အဖိတ်နေ့' : 'Sabbath eve'
  return null
}
function astroLabelsFor(info, lang) {
  if (!info) return []
  const labels = []
  if (info.astro.yatYaza) labels.push(lang === 'mm' ? 'ရက်ရာဇာ' : 'Yat Yaza')
  if (info.astro.pyathada === 'full') labels.push(lang === 'mm' ? 'ပြဿဒါး' : 'Pyathada')
  if (info.astro.pyathada === 'afternoon') labels.push(lang === 'mm' ? 'မွန်းလွဲ ပြဿဒါး' : 'Pyathada (afternoon only)')
  return labels
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function formatTime(iso, lang) {
  if (!iso) return ''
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

function formatDateRange(start, end, lang) {
  // Compare Myanmar-time parts, never local-Date parts: a stored
  // +06:30 datetime compared in device time could split one MMT day
  // across two local days (and vice versa).
  const sp = mmtParts(start)
  const ep = end ? mmtParts(end) : null
  if (!sp) return ''
  const sameDay = !ep || (sp.y === ep.y && sp.m === ep.m && sp.d === ep.d)
  if (lang === 'mm') {
    if (sameDay) return formatMyanmarDate(start, { year: true })
    return `${formatMyanmarDate(start)} – ${formatMyanmarDate(end)}`
  }
  // English branch goes through mmtParts too: the old
  // toLocaleDateString('en-US') on a stored +06:30 datetime could show
  // a different date than the Myanmar branch on a non-MMT device.
  if (sameDay) {
    return `${EN_MONTHS_S[sp.m - 1]} ${sp.d}, ${sp.y}`
  }
  return `${EN_MONTHS_S[sp.m - 1]} ${sp.d} – ${EN_MONTHS_S[ep.m - 1]} ${ep.d}`
}

// English long date ("Wednesday, November 4") from Myanmar-time parts.
function formatDateEnLong(iso) {
  const p = mmtParts(iso)
  if (!p) return ''
  return `${EN_WEEKDAYS[p.weekday]}, ${EN_MONTHS[p.m - 1]} ${p.d}`
}

// ── RSVP Button ───────────────────────────────────────────────
function RsvpButton({ postId }) {
  const location = useLocation()
  const { isLoggedIn, user, isModerator, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [status, setStatus] = useState(null) // null | 'going' | 'interested'
  const [counts, setCounts] = useState({ going: 0, interested: 0 })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    async function load() {

    try {
        // K1 (v9.20): withTimeout — a hung query used to leave the counts
        // at 0 silently forever; the load now always settles.
        const [{ data: all }, { data: mine }] = await withTimeout(Promise.all([
          supabase.from('event_rsvps').select('status').eq('post_id', postId),
          user ? supabase.from('event_rsvps').select('status').eq('post_id', postId).eq('user_id', user.id).maybeSingle() : Promise.resolve({ data: null }),
        ]), 30000, 'RSVP counts')
        const c = { going: 0, interested: 0 }
        ;(all || []).forEach(r => { if (r.status in c) c[r.status]++ })
        setCounts(c)
        setStatus(mine?.status || null)
    
    } catch (e) { console.warn(e) }
  }
    load()
  }, [postId, user])

  async function rsvp(newStatus) {
    if (!isLoggedIn) { showError('အကောင့်ဝင်မှ စာရင်းပေးနိုင်မည်'); navigate('/login', { state: { from: location.pathname } }); return }
    setLoading(true)
    if (status === newStatus) {
      const { error } = await supabase.from('event_rsvps').delete().match({ post_id: postId, user_id: user.id })
      if (error) { showError(error.message); setLoading(false); return }
      setCounts(c => ({ ...c, [newStatus]: Math.max(0, c[newStatus] - 1) }))
      setStatus(null)
      showSuccess('စာရင်း ဖျက်ပြီးပါပြီ')
    } else {
      const { error } = await supabase.from('event_rsvps').upsert(
        { post_id: postId, user_id: user.id, status: newStatus },
        { onConflict: 'post_id,user_id' }
      )
      if (error) { showError(error.message); setLoading(false); return }
      if (status) setCounts(c => ({ ...c, [status]: Math.max(0, c[status] - 1) }))
      setCounts(c => ({ ...c, [newStatus]: c[newStatus] + 1 }))
      setStatus(newStatus)
      showSuccess(newStatus === 'going' ? '✓ ပါဝင်မည် အဖြစ် မှတ်ပြီးပါပြီ' : '✓ စိတ်ဝင်စားသည် အဖြစ် မှတ်ပြီးပါပြီ')
    }
    setLoading(false)
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <button
        onClick={() => rsvp('going')}
        disabled={loading}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
          status === 'going'
            ? 'bg-green-500/25 border-green-500/50 text-green-400'
            : 'bg-white/5 border-white/10 text-white/50 hover:text-white/80 hover:border-white/20'
        }`}
      >
        <CheckCircle size={12} />
        ပါဝင်မည် {counts.going > 0 && <span className="bg-white/15 px-1 rounded-full">{counts.going}</span>}
      </button>
      <button
        onClick={() => rsvp('interested')}
        disabled={loading}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
          status === 'interested'
            ? 'bg-amber-500/25 border-amber-500/50 text-amber-400'
            : 'bg-white/5 border-white/10 text-white/50 hover:text-white/80 hover:border-white/20'
        }`}
      >
        <Star size={11} />
        စိတ်ဝင်စားသည် {counts.interested > 0 && <span className="bg-white/15 px-1 rounded-full">{counts.interested}</span>}
      </button>
    </div>
  )
}

function EventCard({ event, compact = false }) {
  const navigate = useNavigate()
  const { lang } = useLang()
  const { user, isAdmin, isModerator } = useAuth()
  const cover = event.cover_url ? getOptimizedUrl(event.cover_url, { width: 400 }) : null
  const countdown = getCountdown(event.event_start, lang)
  // K2 (v9.20): compare MMT wall-clock parts, not device-local Dates —
  // near midnight a device in another timezone put an event on the
  // wrong day / marked it past too early.
  const startP = mmtParts(event.event_start)
  const endP = event.event_end ? mmtParts(event.event_end) : null
  const nowP = mmtParts(new Date().toISOString())
  const mmtBefore = (a, b) => {
    if (!a || !b) return false
    if (a.y !== b.y) return a.y < b.y
    if (a.m !== b.m) return a.m < b.m
    if (a.d !== b.d) return a.d < b.d
    if (a.hh !== b.hh) return a.hh < b.hh
    return a.mm < b.mm
  }
  const sameMmtDay = (a, b) => !!a && !!b && a.y === b.y && a.m === b.m && a.d === b.d
  const isMultiDay = event.event_end && !sameMmtDay(startP, endP)
  const isPast = mmtBefore(endP || startP, nowP)
  const isToday = sameMmtDay(startP, nowP) || sameMmtDay(mmtParts(event.created_at), nowP)
  const canEdit = isAdmin || isModerator || event.author_id === user?.id

  return (
    <div
      onClick={() => navigate(`/news/${event.id}`)}
      className={`card-listing cursor-pointer overflow-hidden transition-all ${isPast ? 'opacity-60' : ''}`}
    >
      {!compact && cover && (
        <div className="h-36 overflow-hidden relative">
          <img src={cover} alt={event.title} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
          {isToday && (
            <span className="absolute top-2 left-2 bg-green-500 text-white text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">
              ယနေ့
            </span>
          )}
          {isPast && (
            <span className="absolute top-2 right-2 bg-white/20 text-white/60 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase">
              Ended
            </span>
          )}
          {/* Edit button overlay — dropped below the badge when the
              event has ended, so it never overlaps the "Ended" badge
              (both were absolute top-2 right-2). */}
          {canEdit && (
            <button
              onClick={e => { e.stopPropagation(); navigate(`/events/edit/${event.id}`) }}
              className={`absolute ${isPast ? 'top-10' : 'top-2'} right-2 w-7 h-7 bg-black/50 rounded-lg flex items-center justify-center hover:bg-black/70 transition-colors`}
            >
              <Edit3 size={13} className="text-white" />
            </button>
          )}
        </div>
      )}
      <div className="p-4 space-y-2">
        <div className="flex items-start gap-2">
          {/* Date chip — Myanmar-time parts, so mm and en agree on
              non-MMT devices (was: getMonth()/getDate() + en-US). */}
          {event.event_start && (() => {
            const chip = mmtParts(event.event_start)
            if (!chip) return null
            return (
              <div className="flex-shrink-0 w-12 text-center bg-brand-600/30 border border-brand-400/25 rounded-xl py-1.5 px-1">
                <p className="text-[9px] text-brand-300 font-display font-bold uppercase leading-none">
                  {lang === 'mm' ? MM_MONTHS[chip.m - 1] : EN_MONTHS_S[chip.m - 1]}
                </p>
                <p className="text-lg font-display font-bold text-white leading-tight">
                  {chip.d}
                </p>
              </div>
            )
          })()}
          <div className="flex-1 min-w-0">
            <div className="flex items-start gap-1">
              <h3 className="font-display font-semibold text-sm text-white line-clamp-2 leading-snug flex-1">
                {lang === 'mm' ? (event.title_mm || event.title) : event.title}
              </h3>
              {/* Edit button for compact/no-cover cards */}
              {canEdit && compact && (
                <button
                  onClick={e => { e.stopPropagation(); navigate(`/events/edit/${event.id}`) }}
                  className="flex-shrink-0 w-6 h-6 bg-white/8 rounded-lg flex items-center justify-center hover:bg-white/12 transition-colors"
                >
                  <Edit3 size={11} className="text-white/50" />
                </button>
              )}
            </div>
            {event.event_start && (
              <div className="flex items-center gap-1 mt-1 text-white/60">
                <Clock size={10} />
                <span className="text-[10px]">
                  {formatTime(event.event_start, lang)}
                  {isMultiDay ? ` — ${formatDateRange(event.event_start, event.event_end, lang)}` : ''}
                </span>
              </div>
            )}
            {event.event_location && (
              <div className="flex items-center gap-1 mt-0.5 text-white/60">
                <MapPin size={10} />
                <span className="text-[10px] truncate font-myanmar">{event.event_location}</span>
              </div>
            )}
            {countdown && (
              <span className={'inline-block mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/8 ' + countdown.cls}>
                {countdown.label}
              </span>
            )}
          </div>
        </div>

        {!compact && !isPast && (
          <div onClick={e => e.stopPropagation()}>
            <RsvpButton postId={event.id} />
          </div>
        )}
      </div>
    </div>
  )
}

// ── Main Calendar Page ─────────────────────────────────────────
export default function CalendarPage() {
  const navigate = useNavigate()
  const { lang } = useLang()
  const config = useAppConfig()
  const { isLoggedIn, isModerator, isAdmin, user } = useAuth()
  const MONTHS = lang === 'mm' ? MM_MONTHS : EN_MONTHS
  const DAYS   = lang === 'mm' ? MM_DAYS   : EN_DAYS
  useSEO({ title: lang === 'mm' ? 'Event Calendar' : 'Event Calendar' })

  const today = new Date()
  const [viewYear, setViewYear]   = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [selected, setSelected]   = useState(today)
  const [events, setEvents]       = useState([])      // all events for this month
  const [upcoming, setUpcoming]   = useState([])      // next 5 upcoming
  const [loading, setLoading]     = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [viewMode, setViewMode]     = useState('month')
  const [eventCats, setEventCats]   = useState([])
  const [selEventCat, setSelEventCat] = useState(null)
  const [overlays, setOverlays]     = useState(loadOverlays)
  const anyOverlay = overlays.market || overlays.myanmar || overlays.holidays || overlays.sabbath || overlays.yatYaza || overlays.naga
  function toggleOverlay(key) {
    setOverlays(prev => {
      const next = { ...prev, [key]: !prev[key] }
      safeSet('cd_cal_overlays', JSON.stringify(next))
      return next
    })
  }

  // Build calendar grid for current view month
  const firstDay = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const gridCells = Array.from({ length: firstDay + daysInMonth }, (_, i) =>
    i < firstDay ? null : new Date(viewYear, viewMonth, i - firstDay + 1)
  )

  // Load events for current month, widened to cover the displayed week
  // ±1 month: WeeklyView shows the week of `selected`, which can
  // straddle a month boundary, and the old month-only range showed
  // "Event မရှိ" for adjacent-month days.
  const loadEvents = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    // S15 (v9.17): clear the old month's events first — otherwise the
    // previous month's dots linger until the new fetch lands.
    setEvents([])
    const from = new Date(viewYear, viewMonth - 1, 1).toISOString()
    const to   = new Date(viewYear, viewMonth + 2, 1).toISOString()

    // Overlap query: an event belongs to this month if it starts before the
    // month ends AND (starts in the month OR ends in/after it) — the old
    // gte/lt on event_start alone dropped multi-day events that started
    // in the previous month. posts DOES have event_end (schema).
    // 30 s timeout (was none): a hung query used to leave the calendar
    // on "တင်နေသည်..." forever and then show a false "Event မရှိ".
    try {
      const { data, error } = await withTimeout(supabase
        .from('posts')
        .select('id, title, title_mm, cover_url, event_start, event_end, event_location, type, status, author_id, category_id')
        .eq('type', 'event')
        .eq('status', 'published')
        .lt('event_start', to)
        .or(`event_start.gte.${from},event_end.gte.${from}`)
        .order('event_start'), 30000, 'Calendar events')
      if (error) throw error
      setEvents(data || [])
      setLoading(false)
      // Populate the category filter from the events actually loaded.
      // Secondary: a slow/failed category lookup must never gate the
      // calendar — the events are already visible by now.
      const catIds = [...new Set((data || []).map(e => e.category_id).filter(Boolean))]
      if (catIds.length > 0) {
        try {
          const { data: cats, error: catError } = await withTimeout(supabase.from('categories').select('id, name, name_mm, icon').in('id', catIds), 30000, 'Calendar event categories')
          // v9.25 regen #5: a resolve-with-error here wiped the filter
          // options with []. Throw so the catch keeps the last good cats.
          if (catError) throw catError
          setEventCats(cats || [])
        } catch (catErr) { console.warn(catErr) }
      } else {
        setEventCats([])
      }
    } catch (e) {
      console.warn(e)
      setEvents([]); setEventCats([]); setLoadError(true); setLoading(false)
    }
  }, [viewYear, viewMonth])

  // Load upcoming events (next 10 from today)
  // S16 (v9.17): withTimeout + error state, like loadEvents — the old
  // bare .then() failed silently and left "no upcoming" as a false empty.
  const [upcomingError, setUpcomingError] = useState(false)
  async function loadUpcoming() {
    setUpcomingError(false)
    try {
      const nowIso = new Date().toISOString()
      const { data, error } = await withTimeout(supabase
        .from('posts')
        .select('id, title, title_mm, cover_url, event_start, event_end, event_location, type, author_id')
        .eq('type', 'event')
        .eq('status', 'published')
        // Include multi-day events still in progress (event_end >= now),
        // not only events starting in the future.
        .or(`event_start.gte.${nowIso},event_end.gte.${nowIso}`)
        .order('event_start')
        .limit(10), 30000, 'Calendar upcoming')
      if (error) throw error
      setUpcoming(data || [])
    } catch (e) {
      console.warn(e)
      setUpcomingError(true)
    }
  }
  useEffect(() => { loadUpcoming() }, [])

  useEffect(() => { loadEvents() }, [loadEvents])

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11) }
    else setViewMonth(m => m - 1)
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0) }
    else setViewMonth(m => m + 1)
  }

  function goToday() {
    const now = new Date()
    setViewYear(now.getFullYear())
    setViewMonth(now.getMonth())
    setSelected(now)
  }

  // Events on a given day — multi-day events appear on EVERY day in
  // [event_start, event_end], not just the start day.
  // S14 (v9.17): compare MMT date keys, not local-Date instants — a
  // stored +06:30 datetime compared in device time could split one MMT
  // day across two local days (same fix as formatDateRange above).
  function eventsOnDay(date) {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const dayKey = (iso) => {
      const p = mmtParts(iso)
      if (!p) return null
      return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
    }
    return events
      .filter(ev => !selEventCat || ev.category_id === selEventCat)
      .filter(ev => {
        if (!ev.event_start) return false
        const sKey = dayKey(ev.event_start)
        const eKey = ev.event_end ? dayKey(ev.event_end) : sKey
        if (!sKey || !eKey) return false
        return sKey <= key && key <= eKey
      })
  }

  // Events for selected day
  const selectedEvents = selected ? eventsOnDay(selected) : []

  return (
    <div className="pb-8">
      {/* ── Header ── */}
      <div className="px-4 pt-4 pb-2 flex items-start justify-between">
        <div>
          <h1 className="font-display font-bold text-xl text-white">
            {lang === 'mm' ? 'ဖြစ်ရပ် Calendar' : 'Event Calendar'}
          </h1>
          <p className="text-xs text-white/60 mt-0.5">
            {lang === 'mm' ? `${config.app_city || ''} ဖြစ်ရပ်များ` : 'Events'}
          </p>
        </div>
        {/* Create event — Admin / Moderator only */}
        {(isAdmin || isModerator) && (
          <button
            onClick={() => navigate('/events/create')}
            className="flex items-center gap-1.5 btn-primary text-xs px-3 py-2 flex-shrink-0"
          >
            <Plus size={14} /> {lang === 'mm' ? 'Event ထည့်' : 'Add Event'}
          </button>
        )}
      </div>

      {/* ── View toggle ── */}
      <div className="px-4 mb-3 flex flex-wrap items-center gap-2">
        <div className="flex bg-white/5 rounded-xl p-1 border border-white/10">
          <button
            onClick={() => setViewMode('month')}
            className={'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ' + (viewMode === 'month' ? 'bg-brand-600/60 text-brand-200' : 'text-white/50')}
          >
            <LayoutGrid size={12} /> {lang === 'mm' ? 'လ' : 'Month'}
          </button>
          <button
            onClick={() => setViewMode('week')}
            className={'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ' + (viewMode === 'week' ? 'bg-brand-600/60 text-brand-200' : 'text-white/50')}
          >
            <List size={12} /> {lang === 'mm' ? 'ပတ်' : 'Week'}
          </button>
        </div>
        <button
          onClick={goToday}
          className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-white/70 hover:text-white hover:bg-white/10 transition-colors"
        >
          {lang === 'mm' ? 'ယနေ့' : 'Today'}
        </button>
      </div>

      {/* ── Overlay tap chips (v9.45 three, v9.49 six) ──
          The chip itself is tapped and changes colour — no switch
          beside it. Fixed 3-column grid: two compact rows on a
          phone, never horizontal scroll. */}
      <div data-calendar-chips className="px-4 mb-3 grid grid-cols-3 gap-2">
        {[
          { key: 'market', icon: Store, label: lang === 'mm' ? 'ဈေးနေ့' : 'Market day' },
          { key: 'myanmar', icon: Moon, label: lang === 'mm' ? 'မြန်မာပြက္ခဒိန်' : 'Myanmar calendar' },
          { key: 'holidays', icon: Flag, label: lang === 'mm' ? 'ရုံးပိတ်ရက်' : 'Public holidays' },
          { key: 'sabbath', icon: Flower2, label: lang === 'mm' ? 'ဥပုသ်' : 'Sabbath' },
          { key: 'yatYaza', icon: Star, label: lang === 'mm' ? 'ရက်ရာဇာ/ပြဿဒါး' : 'Yat Yaza/Pyathada' },
          { key: 'naga', icon: Compass, label: lang === 'mm' ? 'နဂါးခေါင်း' : 'Naga head' },
        ].map(chip => {
          const Icon = chip.icon
          const on = overlays[chip.key]
          return (
            <button
              key={chip.key}
              type="button"
              data-calendar-chip={chip.key}
              aria-pressed={on}
              onClick={() => toggleOverlay(chip.key)}
              className={'min-w-0 min-h-[40px] flex items-center justify-center gap-1 px-0.5 rounded-full text-[10px] leading-tight font-semibold border transition-colors ' + (on ? 'bg-brand-600/60 text-brand-200 border-brand-400/40' : 'bg-white/5 text-white/50 border-white/10')}
            >
              <Icon size={12} className="flex-shrink-0" />
              <span className="text-center min-w-0 break-words">{chip.label}</span>
            </button>
          )
        })}
      </div>

      {/* ── Category filter ── */}
      {eventCats.length > 0 && (
        <div className="px-4 mb-3 flex flex-wrap gap-2 pb-1">
          <button
            onClick={() => setSelEventCat(null)}
            className={'px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ' + (selEventCat === null ? 'bg-brand-600/60 text-brand-200 border border-brand-400/40' : 'bg-white/5 text-white/50 border border-white/10')}
          >
            {lang === 'mm' ? 'အားလုံး' : 'All'}
          </button>
          {eventCats.map(cat => (
            <button
              key={cat.id}
              onClick={() => setSelEventCat(cat.id === selEventCat ? null : cat.id)}
              className={'flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ' + (selEventCat === cat.id ? 'bg-brand-600/60 text-brand-200 border border-brand-400/40' : 'bg-white/5 text-white/50 border border-white/10')}
            >
              {cat.icon} {lang === 'mm' ? (cat.name_mm || cat.name) : cat.name}
            </button>
          ))}
        </div>
      )}

      {/* ── Month grid ── */}
      <div className={"mx-4 card-dark rounded-3xl overflow-hidden border border-white/6 " + (viewMode === 'month' ? '' : 'hidden')}>
        {/* Month nav */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
          <button
            onClick={prevMonth}
            className="w-8 h-8 rounded-xl bg-white/8 flex items-center justify-center hover:bg-white/12 transition-colors"
          >
            <ChevronLeft size={16} className="text-white/60" />
          </button>
          <div className="text-center">
            <p className="font-display font-bold text-base text-white">
              {MONTHS[viewMonth]}
            </p>
            <p className="text-[10px] text-white/60 font-mono">{viewYear}</p>
            {overlays.myanmar && (
              <p className="text-[10px] text-white/50 font-myanmar mt-0.5">{myanmarMonthSubtitle(viewYear, viewMonth, lang === 'mm')}</p>
            )}
          </div>
          <button
            onClick={nextMonth}
            className="w-8 h-8 rounded-xl bg-white/8 flex items-center justify-center hover:bg-white/12 transition-colors"
          >
            <ChevronRight size={16} className="text-white/60" />
          </button>
        </div>

        {/* Day labels */}
        <div className="grid grid-cols-7 border-b border-white/6">
          {DAYS.map(d => (
            <div key={d} className="py-2 text-center text-[10px] font-display font-bold text-white/60">
              {d}
            </div>
          ))}
        </div>

        {/* Calendar grid */}
        <div className="grid grid-cols-7 p-2 gap-0.5">
          {gridCells.map((date, i) => {
            if (!date) return <div key={`empty-${i}`} />
            const dots = eventsOnDay(date)
            const isToday = isSameDay(date, new Date())
            const isSelected = isSameDay(date, selected)
            const hasDots = dots.length > 0
            const gy = date.getFullYear()
            const gm = date.getMonth() + 1
            const gd = date.getDate()
            const townIdx = anyOverlay ? marketTownIndex(gy, gm, gd) : -1
            const lunar = overlays.myanmar ? myanmarDateFor(gy, gm, gd) : null
            const holiday = overlays.holidays ? holidayNameFor(gy, gm, gd, lang === 'mm') : null
            const dayInfo = (overlays.sabbath || overlays.yatYaza || overlays.naga) ? myanmarDayInfoFor(gy, gm, gd) : null
            const isoDay = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`
            const ariaFacts = []
            if (overlays.market) ariaFacts.push(lang === 'mm' ? `${marketTownName(gy, gm, gd, true)} ဈေးနေ့` : `${marketTownName(gy, gm, gd, false)} market day`)
            if (lunar) ariaFacts.push(formatMyanmarLunarDate(lunar, lang === 'mm'))
            if (holiday) ariaFacts.push(holiday)
            if (overlays.sabbath && sabbathLabelFor(dayInfo, lang)) ariaFacts.push(sabbathLabelFor(dayInfo, lang))
            if (overlays.yatYaza) ariaFacts.push(...astroLabelsFor(dayInfo, lang))
            if (overlays.naga && dayInfo) ariaFacts.push(lang === 'mm' ? `နဂါးခေါင်း ${NAGA_LABEL[dayInfo.naga].my}` : `Naga head ${NAGA_LABEL[dayInfo.naga].en}`)

            return (
              <button
                key={date.toISOString()}
                onClick={() => setSelected(date)}
                aria-label={anyOverlay ? `${gd} ${MONTHS[viewMonth]} ${gy}, ${ariaFacts.join(', ')}` : undefined}
                className={`relative flex flex-col items-center justify-start py-1.5 rounded-xl transition-all ${anyOverlay ? 'min-h-[54px] min-w-0 ' : ''}${
                  isSelected
                    ? 'bg-brand-600/70 border border-brand-400/50'
                    : isToday
                    ? 'bg-gold-500/15 border border-gold-500/30'
                    : hasDots
                    ? 'hover:bg-white/6'
                    : 'hover:bg-white/4'
                }`}
              >
                {lunar && (
                  <span aria-hidden="true" className="absolute top-0.5 left-1 text-[8.5px] leading-none text-white/45">
                    {lang === 'mm' ? toMyanmarDigits(lunar.day) : lunar.day}
                  </span>
                )}
                {lunar && lunar.phase === 'full' && (
                  <span aria-hidden="true" className="absolute top-1 right-1 w-[7px] h-[7px] rounded-full bg-gold-400" />
                )}
                {lunar && lunar.phase === 'new' && (
                  <span aria-hidden="true" className="absolute top-1 right-1 w-[7px] h-[7px] rounded-full border border-white/40" />
                )}
                <span className={`text-xs font-display font-semibold leading-none ${
                  isSelected ? 'text-white' : holiday ? 'text-red-400' : isToday ? 'text-gold-400' : hasDots ? 'text-white' : 'text-white/60'
                }`}>
                  {date.getDate()}
                </span>
                {overlays.market && (
                  <span className={`mt-0.5 max-w-full truncate leading-tight ${lang === 'mm' ? 'text-[9px]' : 'text-[8px]'} ${townIdx === TAUNGGYI_INDEX ? 'text-gold-400 font-semibold' : 'text-white/55'}`}>
                    {marketTownName(gy, gm, gd, lang === 'mm')}
                  </span>
                )}
                {/* Event dots — fixed-height spacer row in overlay
                    mode so rows never jump; unchanged when all off.
                    v9.49 markers share this row (no extra cell row):
                    teal dot = ဥပုသ်, teal ring = အဖိတ်, emerald
                    diamond = ရက်ရာဇာ, rose square = ပြဿဒါး (hollow
                    = afternoon only), arrow = နဂါးခေါင်း. */}
                {anyOverlay ? (
                  <div className="flex gap-0.5 mt-1 h-[10px] items-center flex-wrap justify-center max-w-full">
                    {dayInfo && overlays.sabbath && dayInfo.sabbath.isSabbath && (
                      <span data-calendar-sabbath={isoDay} className="w-[7px] h-[7px] rounded-full bg-teal-300 shrink-0" />
                    )}
                    {dayInfo && overlays.sabbath && !dayInfo.sabbath.isSabbath && dayInfo.sabbath.isSabbathEve && (
                      <span data-calendar-sabbath-eve={isoDay} className="w-[7px] h-[7px] rounded-full border-[1.5px] border-teal-300 shrink-0" />
                    )}
                    {dayInfo && overlays.yatYaza && dayInfo.astro.yatYaza && (
                      <span data-calendar-yat-yaza={isoDay} className="w-[6px] h-[6px] rotate-45 bg-emerald-400 shrink-0" />
                    )}
                    {dayInfo && overlays.yatYaza && dayInfo.astro.pyathada && (
                      <span data-calendar-pyathada={isoDay} data-pyathada-kind={dayInfo.astro.pyathada} className={`w-[6px] h-[6px] shrink-0 ${dayInfo.astro.pyathada === 'full' ? 'bg-rose-400' : 'border-[1.5px] border-rose-400'}`} />
                    )}
                    {dayInfo && overlays.naga && (
                      <span data-calendar-naga={isoDay} aria-hidden="true" className="text-[9px] font-black leading-none text-sky-300">{NAGA_LABEL[dayInfo.naga].arrow}</span>
                    )}
                    {dots.slice(0, 3).map((_, di) => (
                      <div
                        key={di}
                        className={`w-1 h-1 rounded-full ${isSelected ? 'bg-white/70' : 'bg-brand-400'}`}
                      />
                    ))}
                    {dots.length > 3 && (
                      <div className="w-1 h-1 rounded-full bg-white/30" />
                    )}
                  </div>
                ) : hasDots && (
                  <div className="flex gap-0.5 mt-1 flex-wrap justify-center max-w-[28px]">
                    {dots.slice(0, 3).map((_, di) => (
                      <div
                        key={di}
                        className={`w-1 h-1 rounded-full ${isSelected ? 'bg-white/70' : 'bg-brand-400'}`}
                      />
                    ))}
                    {dots.length > 3 && (
                      <div className="w-1 h-1 rounded-full bg-white/30" />
                    )}
                  </div>
                )}
              </button>
            )
          })}
        </div>

        {/* v9.45 legend — enabled overlays only */}
        {anyOverlay && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 px-3 pb-3 pt-1 text-[10px] text-white/60">
            {overlays.market && (
              <span className="flex items-center gap-1">
                <span className="text-gold-400 font-semibold">{lang === 'mm' ? 'တောင်ကြီး' : 'Taunggyi'}</span>
                {lang === 'mm' ? 'ဈေးနေ့' : 'market'}
              </span>
            )}
            {overlays.myanmar && (
              <span className="flex items-center gap-1">
                <span className="w-[7px] h-[7px] rounded-full bg-gold-400" />
                {lang === 'mm' ? 'လပြည့်' : 'Full moon'}
              </span>
            )}
            {overlays.myanmar && (
              <span className="flex items-center gap-1">
                <span className="w-[7px] h-[7px] rounded-full border border-white/40" />
                {lang === 'mm' ? 'လကွယ်' : 'New moon'}
              </span>
            )}
            {overlays.holidays && (
              <span className="flex items-center gap-1">
                <span className="text-red-400 font-semibold">15</span>
                {lang === 'mm' ? 'ရုံးပိတ်ရက်' : 'Public holiday'}
              </span>
            )}
            {overlays.sabbath && (
              <span className="flex items-center gap-1">
                <span className="w-[7px] h-[7px] rounded-full bg-teal-300" />
                {lang === 'mm' ? 'ဥပုသ်နေ့' : 'Sabbath'}
              </span>
            )}
            {overlays.sabbath && (
              <span className="flex items-center gap-1">
                <span className="w-[7px] h-[7px] rounded-full border-[1.5px] border-teal-300" />
                {lang === 'mm' ? 'အဖိတ်နေ့' : 'Sabbath eve'}
              </span>
            )}
            {overlays.yatYaza && (
              <span className="flex items-center gap-1">
                <span className="w-[6px] h-[6px] rotate-45 bg-emerald-400" />
                {lang === 'mm' ? 'ရက်ရာဇာ' : 'Yat Yaza'}
              </span>
            )}
            {overlays.yatYaza && (
              <span className="flex items-center gap-1">
                <span className="w-[6px] h-[6px] bg-rose-400" />
                {lang === 'mm' ? 'ပြဿဒါး' : 'Pyathada'}
              </span>
            )}
            {overlays.naga && (
              <span className="flex items-center gap-1">
                <span className="text-sky-300 font-black">↑</span>
                {lang === 'mm' ? 'နဂါးခေါင်း အရပ်' : 'Naga head direction'}
              </span>
            )}
            <span className="flex items-center gap-1">
              <span className="w-1 h-1 rounded-full bg-brand-400" />
              {lang === 'mm' ? 'Event ရှိသောနေ့' : 'Event day'}
            </span>
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div className="py-3 text-center text-xs text-white/60">
            {lang === 'mm' ? 'တင်နေသည်...' : 'Loading...'}
          </div>
        )}

        {/* Load failed — never show a false "Event မရှိ" for a failed load. */}
        {loadError && !loading && (
          <div className="px-4 mt-3">
            <div className="card-dark rounded-2xl p-4 text-center space-y-2 border border-red-500/30">
              <p className="text-sm text-red-400 font-myanmar">Data တင်မရသေးပါ — ပြန်ကြိုးစားမည်</p>
              <button onClick={loadEvents} className="btn-primary text-xs px-4 py-2">ပြန်ကြိုးစားမည်</button>
            </div>
          </div>
        )}
      </div>

      {/* ── Week view ── */}
      {viewMode === 'week' && (
        <WeeklyView
          events={selEventCat ? events.filter(e => e.category_id === selEventCat) : events}
          selected={selected}
          setSelected={setSelected}
          lang={lang}
          overlays={overlays}
        />
      )}

      {/* ── Selected day events ──
          v9.46: single-slot — inline below 1024, right rail above.
          The month grid, view toggle and category chips stay in
          the centre column (9.45 overlay toggles compose here). */}
      <RightRailSlot railClassName="flex flex-col gap-6">
      <div className="px-4 mt-5 lg:px-0 lg:mt-0">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="font-display font-bold text-sm text-white">
              {lang === 'mm'
                ? formatMyanmarDate(selected.toISOString(), { weekday: true, year: true })
                : formatDateEnLong(selected.toISOString())}
            </p>
            {selectedEvents.length === 0 && (
              <p className="text-xs text-white/60 mt-0.5 font-myanmar">
                {lang === 'mm' ? 'ဤရက်တွင် Event မရှိပါ' : 'No events on this day'}
              </p>
            )}
          </div>
          {isSameDay(selected, new Date()) && (
            <span className="badge bg-green-500/20 text-green-400 border border-green-500/30 text-[9px]">{lang === 'mm' ? 'ဒီနေ့' : 'Today'}</span>
          )}
        </div>

        {anyOverlay && (() => {
          const sy = selected.getFullYear()
          const sm = selected.getMonth() + 1
          const sd = selected.getDate()
          const selHoliday = overlays.holidays ? holidayNameFor(sy, sm, sd, lang === 'mm') : null
          const selInfo = (overlays.sabbath || overlays.yatYaza || overlays.naga) ? myanmarDayInfoFor(sy, sm, sd) : null
          const selSabbath = overlays.sabbath ? sabbathLabelFor(selInfo, lang) : null
          const selAstro = overlays.yatYaza ? astroLabelsFor(selInfo, lang) : []
          const beliefNote = lang === 'mm'
            ? 'ရိုးရာအယူအဆအဖြစ် စိတ်ဝင်စားဖွယ်ရာသာ ဖော်ပြထားခြင်းဖြစ်ပြီး ကျမ်းဂန်ဇယားများ အချင်းချင်း ကွဲလွဲနိုင်ပါသည်။'
            : 'Traditional belief, shown for interest only; published tables can differ from one another.'
          return (
            <div className="space-y-1 mb-3">
              {overlays.market && (
                <p className="flex items-center gap-1.5 text-xs text-white/80">
                  <Store size={13} className="text-gold-400 flex-shrink-0" />
                  <span>
                    <span className={marketTownIndex(sy, sm, sd) === TAUNGGYI_INDEX ? 'text-gold-400 font-semibold' : ''}>
                      {marketTownPanelName(sy, sm, sd, lang === 'mm')}
                    </span>
                    {lang === 'mm' ? ' ဈေးနေ့' : ' market day'}
                  </span>
                </p>
              )}
              {overlays.myanmar && (
                <p className="flex items-center gap-1.5 text-xs text-white/80">
                  <Moon size={13} className="text-white/60 flex-shrink-0" />
                  <span>{lang === 'mm' ? `မြန်မာရက် — ${formatMyanmarLunarDate(myanmarDateFor(sy, sm, sd), true)}` : `Myanmar date — ${formatMyanmarLunarDate(myanmarDateFor(sy, sm, sd), false)}`}</span>
                </p>
              )}
              {selHoliday && (
                <p className="flex items-center gap-1.5 text-xs text-white/80">
                  <Flag size={13} className="text-red-400 flex-shrink-0" />
                  <span>{lang === 'mm' ? `ရုံးပိတ်ရက် — ${selHoliday}` : `Public holiday — ${selHoliday}`}</span>
                </p>
              )}
              {selSabbath && (
                <p data-calendar-detail-sabbath className="flex items-center gap-1.5 text-xs text-white/80">
                  <Flower2 size={13} className="text-teal-300 flex-shrink-0" />
                  <span>{lang === 'mm' ? `ဥပုသ် — ${selSabbath}` : `Sabbath — ${selSabbath}`}</span>
                </p>
              )}
              {selInfo && overlays.yatYaza && (
                <p data-calendar-detail-astro className="flex flex-wrap items-center gap-1.5 text-xs text-white/80">
                  <Star size={13} className="text-emerald-400 flex-shrink-0" />
                  <span>
                    {(lang === 'mm' ? 'ရက်ရာဇာ/ပြဿဒါး — ' : 'Yat Yaza/Pyathada — ')
                      + (selAstro.length ? selAstro.join(' · ') : (lang === 'mm' ? 'မရှိပါ' : 'Neither'))}
                  </span>
                  <span data-calendar-astro-note><InfoTip text={beliefNote} lang={lang} /></span>
                </p>
              )}
              {selInfo && overlays.naga && (
                <p data-calendar-detail-naga className="flex flex-wrap items-center gap-1.5 text-xs text-white/80">
                  <Compass size={13} className="text-sky-300 flex-shrink-0" />
                  <span>
                    {(lang === 'mm' ? 'နဂါးခေါင်း — ' : 'Naga head — ')
                      + `${NAGA_LABEL[selInfo.naga].arrow} ${lang === 'mm' ? NAGA_LABEL[selInfo.naga].my : NAGA_LABEL[selInfo.naga].en}`}
                  </span>
                  {!overlays.yatYaza && (
                    <span data-calendar-astro-note><InfoTip text={beliefNote} lang={lang} /></span>
                  )}
                </p>
              )}
            </div>
          )
        })()}

        <div className="space-y-2">
          {selectedEvents.map(ev => (
            <EventCard key={ev.id} event={ev} />
          ))}
        </div>
      </div>

      {/* ── Upcoming events ── */}
      {upcoming.length > 0 && (
        <div className="px-4 mt-6 lg:px-0 lg:mt-0">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="font-display font-bold text-sm text-white">
                {lang === 'mm' ? 'လာမည့် ဖြစ်ရပ်များ' : 'Upcoming Events'}
              </p>
              <p className="text-[10px] text-white/60 mt-0.5">
                {lang === 'mm' ? 'နောက်ထပ် ဖြစ်ရပ်များ' : 'Next scheduled events'}
              </p>
            </div>
            <button
              onClick={() => navigate('/news?type=event')}
              className="text-xs text-brand-300 hover:text-brand-200 transition-colors font-semibold"
            >
              {lang === 'mm' ? 'အားလုံး →' : 'See all →'}
            </button>
          </div>
          <div className="space-y-2">
            {upcoming.slice(0, 5).map(ev => (
              <EventCard key={ev.id} event={ev} compact />
            ))}
          </div>
        </div>
      )}

      </RightRailSlot>

      {/* S16 (v9.17): upcoming load failed — retry, not a false empty. */}
      {upcomingError && upcoming.length === 0 && (
        <div className="px-4 mt-6">
          <div className="card-dark rounded-2xl p-4 text-center space-y-2 border border-red-500/30">
            <p className="text-sm text-red-400 font-myanmar">လာမည့် Event များ တင်မရပါ</p>
            <button onClick={loadUpcoming} className="btn-primary text-xs px-4 py-2">ပြန်ကြိုးစားမည်</button>
          </div>
        </div>
      )}

      {/* Empty full month state */}
      {!loading && !loadError && events.length === 0 && upcoming.length === 0 && (
        <div className="flex flex-col items-center py-14 text-center px-8">
          <span className="text-5xl mb-4">📅</span>
          <p className="font-display font-semibold text-white/50">
            {lang === 'mm' ? 'Event မရှိသေးပါ' : 'No events yet'}
          </p>
          <p className="text-xs text-white/60 mt-1 font-myanmar">
            {lang === 'mm' ? 'ဤလတွင် Event မရှိပါ' : 'No events scheduled for this month'}
          </p>
        </div>
      )}
    </div>
  )
}