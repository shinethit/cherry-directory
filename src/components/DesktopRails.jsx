import { createContext, useContext, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Home, Search, Calendar, Users, User, Bookmark, PlusCircle, Shield, ChevronRight, GraduationCap } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { fetchCategories } from '../lib/prefetch'
import { supabase } from '../lib/supabase'
import { mmtParts, MY_MONTHS, formatMyanmarDate } from '../lib/myanmarDate'
import { TABLET_MIN, DESKTOP_MIN } from '../lib/desktopLayout'

// v9.46 big-screen columns. Single-slot rule: a page section that
// moves to a rail is rendered ONCE — inline in the page flow below
// the breakpoint (phone/tablet markup byte-for-byte the same DOM),
// or portalled into the rail at/above it. Never both, so no
// data-fetching card or listener is ever duplicate-mounted.
// Crossing a breakpoint remounts the moved subtree once (React
// Query cache is shared, listeners clean up on unmount).

const SlotContext = createContext({ leftEl: null, rightEl: null })

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false,
  )
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mql = window.matchMedia(query)
    const onChange = (e) => setMatches(e.matches)
    setMatches(mql.matches)
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange)
      return () => mql.removeEventListener('change', onChange)
    }
    mql.addListener(onChange)
    return () => mql.removeListener(onChange)
  }, [query])
  return matches
}

// Generic slot: `minWidth` is where the section leaves the centre
// column for its rail. `railOnly` sections (new desktop-only cards)
// render nothing below the breakpoint instead of inline, so the
// phone page gains no new content.
function RailSlot({ side, minWidth, railOnly = false, railClassName = 'space-y-4', children }) {
  const { leftEl, rightEl } = useContext(SlotContext)
  const wide = useMediaQuery(`(min-width: ${minWidth}px)`)
  const target = side === 'left' ? leftEl : rightEl
  if (wide && target) {
    return createPortal(
      <div className={railClassName} data-rail-slot={side}>{children}</div>,
      target,
    )
  }
  if (railOnly) return null
  // Below the breakpoint (or before the shell containers register,
  // and in unit tests that render a page without the shell) the
  // section stays exactly where it always was.
  return <>{children}</>
}

export function LeftRailSlot({ children, railClassName }) {
  return (
    <RailSlot side="left" minWidth={TABLET_MIN} railClassName={railClassName || 'card-dark rounded-2xl p-3'}>
      {children}
    </RailSlot>
  )
}

export function RightRailSlot({ children, railOnly = false, railClassName }) {
  return (
    <RailSlot side="right" minWidth={DESKTOP_MIN} railOnly={railOnly} railClassName={railClassName}>
      {children}
    </RailSlot>
  )
}

// ── Shared right-rail cards (pure: data arrives via props) ──────

export function EmergencyRailCard() {
  const { lang } = useLang()
  const navigate = useNavigate()
  return (
    <div className="card-dark rounded-2xl p-4">
      <h2 className="font-display font-bold text-base text-white mb-1">
        🆘 {lang === 'mm' ? 'အရေးပေါ်' : 'Emergency'}
      </h2>
      <p className="text-xs text-white/60 font-myanmar leading-relaxed mb-3">
        {lang === 'mm'
          ? 'ဆေးရုံ · မီးသတ် · ရဲစခန်း ဖုန်းနံပါတ်များ တစ်နေရာတည်း'
          : 'Hospital, fire and police numbers in one place'}
      </p>
      <button
        onClick={() => navigate('/emergency')}
        className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-display font-bold transition-colors"
      >
        {lang === 'mm' ? 'အရေးပေါ် နံပါတ်များ' : 'Emergency numbers'}
      </button>
    </div>
  )
}

export function FeaturedRailCard({ items }) {
  const { lang } = useLang()
  const navigate = useNavigate()
  if (!items || items.length === 0) return null
  return (
    <div className="card-dark rounded-2xl p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-display font-bold text-base text-white">
          ⭐ {lang === 'mm' ? 'Featured လုပ်ငန်းများ' : 'Featured businesses'}
        </h2>
        <button
          onClick={() => navigate('/directory?featured=true')}
          className="text-brand-300 text-xs font-semibold hover:text-brand-200 transition-colors"
        >
          {lang === 'mm' ? 'အားလုံး' : 'See all'} →
        </button>
      </div>
      <div className="space-y-1">
        {items.slice(0, 5).map((l) => (
          <button
            key={l.id}
            onClick={() => navigate(`/directory/${l.id}`)}
            className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/5 transition-colors text-left"
          >
            <span className="text-lg flex-shrink-0">{l.category?.icon || '🏢'}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-white truncate font-myanmar">
                {lang === 'mm' ? (l.name_mm || l.name) : (l.name || l.name_mm)}
              </span>
              {(l.ward || l.city) && (
                <span className="block text-[11px] text-white/50 truncate font-myanmar">
                  {[l.ward, l.city].filter(Boolean).join(' · ')}
                </span>
              )}
            </span>
            <ChevronRight size={14} className="text-white/30 flex-shrink-0" />
          </button>
        ))}
      </div>
    </div>
  )
}

export function UpcomingRailCard({ items }) {
  const { lang } = useLang()
  const navigate = useNavigate()
  return (
    <div className="card-dark rounded-2xl p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-display font-bold text-base text-white">
          📅 {lang === 'mm' ? 'လာမည့် ဖြစ်ရပ်များ' : 'Upcoming events'}
        </h2>
        <button
          onClick={() => navigate('/calendar')}
          className="text-brand-300 text-xs font-semibold hover:text-brand-200 transition-colors"
        >
          {lang === 'mm' ? 'အားလုံး' : 'See all'} →
        </button>
      </div>
      {!items || items.length === 0 ? (
        <p className="text-white/50 text-sm font-myanmar py-2">
          {lang === 'mm' ? 'လာမည့် ဖြစ်ရပ် မရှိသေးပါ' : 'No upcoming events'}
        </p>
      ) : (
        <div className="space-y-1">
          {items.slice(0, 3).map((ev) => {
            const parts = mmtParts(ev.event_start)
            return (
              <button
                key={ev.id}
                onClick={() => navigate(`/news/${ev.id}`)}
                className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 transition-colors text-left"
              >
                <span className="flex-shrink-0 w-11 text-center bg-brand-600/30 border border-brand-400/25 rounded-xl py-1.5">
                  <span className="block text-[10px] text-brand-300 font-display font-bold uppercase leading-none">
                    {parts ? MY_MONTHS[parts.m - 1] : ''}
                  </span>
                  <span className="block text-base font-display font-bold text-white leading-tight">
                    {parts ? parts.d : ''}
                  </span>
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-display font-semibold text-white truncate font-myanmar">
                    {lang === 'mm' ? (ev.title_mm || ev.title) : (ev.title || ev.title_mm)}
                  </span>
                  <span className="block text-[11px] text-white/50 truncate font-myanmar">
                    {ev.event_location || formatMyanmarDate(ev.event_start)}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

// Shared events/featured/emergency stack for feed routes and the
// Directory category levels. Same React Query keys AND same query
// shape as HomePage (['home','events'] / ['home','featured']), so
// the cache is shared and a rail never causes a second fetch of
// data Home already has. Queries are enabled only at >=1024: the
// rail is display:none below that and must not fetch on phone.
export function GenericRightRail() {
  const wide = useMediaQuery(`(min-width: ${DESKTOP_MIN}px)`)
  const eventsQ = useQuery({
    queryKey: ['home', 'events'],
    queryFn: async () => {
      const res = await supabase.from('posts').select('id, title, title_mm, event_start, event_end, event_location, cover_url').eq('type', 'event').eq('status', 'published').gte('event_start', new Date().toISOString()).order('event_start').limit(3)
      if (res.error) throw res.error
      return res.data || []
    },
    enabled: wide,
    retryDelay: 2000,
  })
  const featuredQ = useQuery({
    queryKey: ['home', 'featured'],
    queryFn: async () => {
      const res = await supabase.from('listings').select('*, category:categories(name, name_mm, icon)').eq('status', 'approved').eq('is_featured', true).limit(4)
      if (res.error) throw res.error
      return res.data || []
    },
    enabled: wide,
    retryDelay: 2000,
  })
  return (
    <>
      <UpcomingRailCard items={eventsQ.data ?? []} />
      <FeaturedRailCard items={featuredQ.data ?? []} />
      <EmergencyRailCard />
    </>
  )
}

// ── Left rail ────────────────────────────────────────────────────

const NAV_ITEMS = [
  { path: '/', icon: Home, mm: 'ပင်မ', en: 'Home' },
  { path: '/directory', icon: Search, mm: 'ရှာဖွေ', en: 'Search' },
  { path: '/community', icon: Users, mm: 'အသိုင်းအဝိုင်း', en: 'Community' },
  { path: '/calendar', icon: Calendar, mm: 'ပြက္ခဒိန်', en: 'Calendar' },
  { path: '/profile', icon: User, mm: 'ပရိုဖိုင်', en: 'Profile' },
  { path: '/saved', icon: Bookmark, mm: 'သိမ်းထားသော', en: 'Saved' },
  { path: '/nationwide-schools', icon: GraduationCap, mm: 'နိုင်ငံတစ်ဝန်း ကျောင်းစာရင်း', en: 'Nationwide Schools' },
]

function LeftRail({ leftSlotRef }) {
  const location = useLocation()
  const { isAdmin, isModerator } = useAuth()
  const { lang } = useLang()
  const tablet = useMediaQuery(`(min-width: ${TABLET_MIN}px)`)
  // Same ['categories'] key + fetchCategories as Home/Directory/
  // prefetch: one shared cache entry, no duplicate fetch. Enabled
  // only >=768 so the hidden phone rail never triggers a query.
  const categoriesQ = useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
    enabled: tablet,
  })
  const categories = categoriesQ.data ?? []
  const isActive = (path) =>
    path === '/' ? location.pathname === '/' : location.pathname === path || location.pathname.startsWith(path + '/')

  return (
    <nav
      aria-label={lang === 'mm' ? 'အဓိက မီနူး' : 'Main menu'}
      data-testid="left-rail"
      className="rail946 hidden md:block"
    >
      <div className="flex flex-col gap-3 pb-2">
        <div className="card-dark rounded-2xl p-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = isActive(item.path)
            return (
              <NavLink
                key={item.path}
                to={item.path}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-myanmar transition-colors ${
                  active
                    ? 'bg-brand-600/30 text-brand-200 font-bold'
                    : 'text-white/70 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon size={18} className="flex-shrink-0" />
                <span className="truncate">{lang === 'mm' ? item.mm : item.en}</span>
              </NavLink>
            )
          })}
          {(isAdmin || isModerator) && (
            <NavLink
              to="/admin"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                isActive('/admin')
                  ? 'bg-amber-500/20 text-amber-300 font-bold'
                  : 'text-amber-400/80 hover:bg-amber-500/10'
              }`}
            >
              <Shield size={18} className="flex-shrink-0" />
              <span className="truncate">Admin</span>
            </NavLink>
          )}
          <NavLink
            to="/submit"
            className="mt-2 flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white text-sm font-display font-bold shadow-lg shadow-brand-900/40 border border-white/20 hover:brightness-110 transition"
          >
            <PlusCircle size={18} className="flex-shrink-0" />
            {lang === 'mm' ? 'လုပ်ငန်း တင်မည်' : 'Add a business'}
          </NavLink>
        </div>

        {/* Page filters (Directory/Search) portal in here >=768. */}
        <div ref={leftSlotRef} data-slot-target="left" className="flex flex-col gap-3 empty:hidden" />

        <div className="card-dark rounded-2xl p-2">
          <h2 className="px-3 pt-2 pb-1 font-display font-bold text-sm text-white">
            {lang === 'mm' ? 'အမျိုးအစားများ' : 'Categories'}
          </h2>
          {categories.length === 0 ? (
            <p className="px-3 py-2 text-xs text-white/50 font-myanmar">
              {categoriesQ.isLoading
                ? (lang === 'mm' ? 'တင်နေသည်…' : 'Loading…')
                : (lang === 'mm' ? 'အမျိုးအစား မရှိသေးပါ' : 'No categories yet')}
            </p>
          ) : (
            categories.map((cat) => (
              <NavLink
                key={cat.id}
                to={`/directory?cat=${cat.id}`}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-myanmar text-white/70 hover:bg-white/5 hover:text-white transition-colors"
              >
                <span className="text-base flex-shrink-0">{cat.icon}</span>
                <span className="flex-1 min-w-0 truncate">
                  {lang === 'mm' ? (cat.name_mm || cat.name) : (cat.name || cat.name_mm)}
                </span>
                <span className="flex-shrink-0 bg-brand-600/30 px-2 py-0.5 rounded-full text-[11px] font-bold text-brand-300">
                  {cat.listing_count == null ? '–' : cat.listing_count}
                </span>
              </NavLink>
            ))
          )}
        </div>
      </div>
    </nav>
  )
}

// ── Shell ────────────────────────────────────────────────────────
// variant: 'three' (left+centre+right >=1024), 'two' (left+capped
// centre), 'wide' (left+wide centre, admin). Below 768 the shell is
// a plain block and <main> keeps its exact phone classes.
export function DesktopShell({ variant = 'two', genericRight = false, chat = false, children }) {
  const [leftEl, setLeftEl] = useState(null)
  const [rightEl, setRightEl] = useState(null)
  const { lang } = useLang()
  return (
    <SlotContext.Provider value={{ leftEl, rightEl }}>
      <div className="shell946 w-full flex-1" data-variant={variant} data-chat={chat ? 'true' : undefined} data-testid="desktop-shell">
        <LeftRail leftSlotRef={setLeftEl} />
        <main className={`min-w-0 flex-1 pb-32 ${chat ? 'md:pb-0' : 'md:pb-10'}`}>
          {children}
        </main>
        {variant === 'three' && (
          <aside
            aria-label={lang === 'mm' ? 'နောက်ထပ် အချက်အလက်များ' : 'More information'}
            data-testid="right-rail"
            className="rail946 hidden lg:block"
          >
            <div className="flex flex-col gap-4 pb-2">
              <div ref={setRightEl} data-slot-target="right" className="flex flex-col gap-4 empty:hidden" />
              {genericRight && <GenericRightRail />}
            </div>
          </aside>
        )}
      </div>
    </SlotContext.Provider>
  )
}
