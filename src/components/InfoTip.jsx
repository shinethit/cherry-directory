import { useEffect, useRef, useState } from 'react'
import { Info } from 'lucide-react'

// ⓘ info tip (user rule 2026-12-14): small explanation texts are
// collected under an info icon instead of being shown inline.
// Same tap-to-toggle pattern as TierBadge's explanation popover.
//
// v9.48 tap fix: the open panel used to EAT taps — it sat over the
// control below its label with pointer events on, no outside-tap
// close, so tapping that control did nothing and the panel stayed.
// Now the panel is pointer-events-none (taps pass through to the
// control beneath), any outside tap or Escape closes it, and a
// panel that would run off the right edge flips to right-aligned
// instead of being clipped by overflow-x: clip.
export default function InfoTip({ text, children, lang = 'mm', className = '' }) {
  const [open, setOpen] = useState(false)
  const [alignRight, setAlignRight] = useState(false)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function toggle(e) {
    e.stopPropagation()
    if (!open && wrapRef.current) {
      // Panel is w-60 (240px); flip when it would cross the right
      // edge (16px page padding kept clear).
      const r = wrapRef.current.getBoundingClientRect()
      setAlignRight(r.left + 240 > window.innerWidth - 16)
    }
    setOpen(v => !v)
  }

  return (
    <span ref={wrapRef} className={`relative inline-flex align-middle ${className}`}>
      <button
        type="button"
        data-testid="info-tip-btn"
        onClick={toggle}
        aria-expanded={open}
        aria-label={lang === 'mm' ? 'အသေးစိတ် ရှင်းလင်းချက်' : 'More information'}
        title={lang === 'mm' ? 'အသေးစိတ် ရှင်းလင်းချက်' : 'More information'}
        className="inline-flex items-center justify-center w-8 h-8 -mx-1 rounded-full text-white/50 hover:text-brand-300 hover:bg-white/8 transition-colors flex-shrink-0"
      >
        <Info size={14} />
      </button>
      {open && (
        <span
          data-testid="info-tip-panel"
          className={`absolute top-full ${alignRight ? 'right-0' : 'left-0'} mt-1.5 z-50 w-60 max-w-[calc(100vw-2rem)] rounded-xl bg-[#1a0030] border border-white/15 p-3 text-left shadow-xl shadow-black/50 pointer-events-none`}
        >
          <span className="block text-[11px] text-white/70 leading-relaxed font-myanmar">
            {children || text}
          </span>
        </span>
      )}
    </span>
  )
}
