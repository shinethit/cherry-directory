import { useState } from 'react'
import { Info } from 'lucide-react'

// ⓘ info tip (user rule 2026-12-14): small explanation texts are
// collected under an info icon instead of being shown inline.
// Same tap-to-toggle pattern as TierBadge's explanation popover.
export default function InfoTip({ text, children, lang = 'mm', className = '' }) {
  const [open, setOpen] = useState(false)
  return (
    <span className={`relative inline-flex align-middle ${className}`}>
      <button
        type="button"
        data-testid="info-tip-btn"
        onClick={(e) => { e.stopPropagation(); setOpen(v => !v) }}
        aria-expanded={open}
        aria-label={lang === 'mm' ? 'အသေးစိတ် ရှင်းလင်းချက်' : 'More information'}
        title={lang === 'mm' ? 'အသေးစိတ် ရှင်းလင်းချက်' : 'More information'}
        className="inline-flex items-center justify-center w-6 h-6 rounded-full text-white/50 hover:text-brand-300 hover:bg-white/8 transition-colors flex-shrink-0"
      >
        <Info size={14} />
      </button>
      {open && (
        <span
          data-testid="info-tip-panel"
          className="absolute top-full left-0 mt-1.5 z-50 w-60 max-w-[calc(100vw-2rem)] rounded-xl bg-[#1a0030] border border-white/15 p-3 text-left shadow-xl shadow-black/50"
        >
          <span className="block text-[11px] text-white/70 leading-relaxed font-myanmar">
            {children || text}
          </span>
        </span>
      )}
    </span>
  )
}
