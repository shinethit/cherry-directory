import { useCallback, useEffect, useRef, useState } from 'react'

// v9.48: lazy chunk loader for a heavy section embedded inside a page
// (the nationwide schools dataset under the Education category).
// App.jsx's lazyWithRetry is route-level and its failure screen is a
// full-page ErrorScreen; an embedded section must fail IN PLACE with
// its own retry, never take the host page down. Same retry shape as
// loadChunkWithRetry (first try + 2 retries, 1 s / 3 s backoff —
// slow mobile data + the SW's synthetic 503 for an uncached chunk).
const RETRY_DELAYS_MS = [1000, 3000]

export default function LazyChunk({ load, props = {}, label = 'စာရင်း' }) {
  const [Comp, setComp] = useState(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const loadRef = useRef(load)
  loadRef.current = load

  const start = useCallback(async () => {
    setFailed(false)
    for (let i = 0; i <= RETRY_DELAYS_MS.length; i++) {
      try {
        const mod = await loadRef.current()
        setComp(() => mod.default)
        return
      } catch (err) {
        console.warn(`[chunk] Section load failed (attempt ${i + 1}/${RETRY_DELAYS_MS.length + 1}):`, err)
        if (i < RETRY_DELAYS_MS.length) {
          await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[i]))
        }
      }
    }
    setFailed(true)
  }, [])

  useEffect(() => { start() }, [start, attempt])

  if (Comp) return <Comp {...props} />
  if (failed) {
    return (
      <div className="card-dark rounded-2xl p-5 text-center space-y-3">
        <p className="text-sm text-white/70 font-myanmar">
          {label} တင်မရသေးပါ — အင်တာနက် နှေးနေနိုင်သည်
        </p>
        <button
          type="button"
          onClick={() => setAttempt((n) => n + 1)}
          className="btn-primary text-xs px-4 py-2"
        >
          ပြန်ကြိုးစားမည်
        </button>
      </div>
    )
  }
  return (
    <div className="flex items-center justify-center py-16">
      <div className="text-center">
        <div className="w-8 h-8 border-3 border-brand-400 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-white/60 text-xs font-myanmar">{label} တင်နေသည်...</p>
      </div>
    </div>
  )
}
