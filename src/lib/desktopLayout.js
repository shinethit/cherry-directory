// v9.46: big-screen column layout — pure route/breakpoint helpers.
// Phone (<768) is untouched: the shell is a plain block, the rails are
// display:none, and page sections render inline exactly as before.
// 768–1023: left rail + centre. >=1024: left + centre + right rail on
// the feed/detail routes ('three'); forms/chat/profile/info keep a
// capped centre with no right rail ('two'); admin gets the wider
// centre+right width ('wide'). Grid track sizes live in index.css
// (.shell946) — this module only decides WHICH shape a route gets.

export const TABLET_MIN = 768
export const DESKTOP_MIN = 1024
export const WIDE_MIN = 1440

// Routes whose right rail is the shared events/featured/emergency
// stack rendered by the shell itself (the page supplies no slot).
const GENERIC_RIGHT_EXACT = ['/community', '/news', '/jobs', '/lost-found', '/notices']
const GENERIC_RIGHT_DETAIL = [/^\/news\/[^/]+$/, /^\/lost-found\/[^/]+$/]

function isNewsForm(pathname) {
  return pathname === '/news/create' || pathname.startsWith('/news/edit/')
}

export function shellVariantForPath(pathname) {
  const p = pathname || '/'
  if (p === '/admin' || p.startsWith('/admin/')) return 'wide'
  if (isNewsForm(p)) return 'two'
  if (
    p === '/' ||
    p === '/directory' ||
    p === '/search' ||
    p === '/calendar' ||
    GENERIC_RIGHT_EXACT.includes(p) ||
    /^\/directory\/[^/]+$/.test(p) ||
    GENERIC_RIGHT_DETAIL.some((re) => re.test(p))
  ) {
    return 'three'
  }
  return 'two'
}

export function hasGenericRightRail(pathname) {
  const p = pathname || '/'
  if (isNewsForm(p)) return false
  return GENERIC_RIGHT_EXACT.includes(p) || GENERIC_RIGHT_DETAIL.some((re) => re.test(p))
}

export function isChatPath(pathname) {
  return pathname === '/chat'
}

// Normalise a filesystem path to forward slashes so path comparisons
// in tests behave the same on Windows (backslash) and Linux.
// (9.19/9.25 lesson: endsWith('components/Header.jsx') never matches
// a Windows backslash path.)
export function normalizeFsPath(p) {
  return String(p ?? '').replace(/\\/g, '/')
}
