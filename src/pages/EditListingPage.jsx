import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Save, MapPin, Search, X, Plus, Minus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { withTimeout } from '../lib/withTimeout'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { useSEO } from '../hooks/useSEO'
import { useAuditLog } from '../hooks/useAuditLog'
import { uploadImage } from '../lib/cloudinary'
import { ImageUploader } from '../components/UI'
import { useAppConfig } from '../contexts/AppConfigContext'
import { BusinessHoursEditor } from '../components/BusinessHours'
import LocationPicker from '../components/LocationPicker'
import { showError, showSuccess } from '../lib/toast'
import { validateListing, toLatinDigits } from '../lib/validation'
import { draftKey, saveDraft, loadDraft, clearDraft, debounce } from '../lib/draftStorage'
import { goBackOrHome } from '../lib/navigation'
import { buildListingStatusUpdate } from '../lib/listingStatus'

function Field({ label, children, required, error }) {
  return (
    <div>
      <label className="block text-xs text-white/50 mb-1.5">
        {label} {required && <span className="text-brand-400">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-400 mt-1 font-myanmar">{error}</p>}
    </div>
  )
}

export default function EditListingPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { profile, isAdmin, isModerator, loading: authLoading, profileLoading } = useAuth()
  const { lang } = useLang()
  const { log } = useAuditLog()
  const config = useAppConfig()
  useSEO({ title: 'Edit Listing' })

  const [original, setOriginal] = useState(null)
  const [categories, setCategories] = useState([])
  const [categoriesError, setCategoriesError] = useState(false)
  const [form, setForm] = useState(null)
  const [logoUploading, setLogoUploading] = useState(false)
  const [coverUploading, setCoverUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [locationLoading, setLocationLoading] = useState(false)
  const [saved, setSaved] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [canEdit, setCanEdit] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [adminFieldSaving, setAdminFieldSaving] = useState(false)
  const [showMapPicker, setShowMapPicker] = useState(false)
  const [catSearch, setCatSearch] = useState('')
  // v9.17 (Issue 2): draft autosave — an iOS-evicted PWA reload used to
  // lose every unsaved edit. draftRestored = a draft was applied over
  // the server row; draftMode = the server load failed and the form is
  // rendering from the draft alone (amber banner + Retry).
  const [draftRestored, setDraftRestored] = useState(false)
  const [draftMode, setDraftMode] = useState(false)
  const saveDraftDebounced = useRef(null)
  // B17: photos removed in the form are only gone from local state — the
  // DB keeps them until Save. Keep them here so the user can undo.
  const [removedPhotos, setRemovedPhotos] = useState([])

  // v9.48: retry ONLY the category list (re-running load() would
  // reset the form from the server and lose edits in progress).
  async function retryCategories() {
    setCategoriesError(false)
    try {
      const { data, error } = await withTimeout(
        supabase.from('categories').select('*').eq('type', 'directory').order('sort_order'),
        30000, 'Edit categories')
      if (error) throw error
      setCategories(data || [])
    } catch (err) {
      console.warn('Edit categories retry failed:', err)
      setCategoriesError(true)
    }
  }

  async function load() {
    setLoadError(false)
    setNotFound(false)
    try {
      // 30 s timeout (was 12 s): on slow mobile data 12 s was not
      // enough and the whole form failed. allSettled: the listing is
      // core, the category list is not — a slow/failed categories
      // query must not block editing the listing itself.
      const [listingRes, catsRes] = await withTimeout(Promise.allSettled([
        supabase.from('listings').select('*, category:categories(name, name_mm, icon)').eq('id', id).single(),
        supabase.from('categories').select('*').eq('type', 'directory').order('sort_order'),
      ]), 30000, 'Edit listing')
      const { data: listing, error: listingErr } = listingRes.status === 'fulfilled'
        ? listingRes.value
        : { data: null, error: listingRes.reason }
      const cats = catsRes.status === 'fulfilled' ? catsRes.value.data : null
      // v9.48: surface the failure with a retry — the category select
      // used to sit empty with no explanation.
      if (catsRes.status !== 'fulfilled' || catsRes.value.error) {
        console.warn('Edit listing categories failed:', catsRes.reason || catsRes.value.error)
        setCategoriesError(true)
      }
      // .single() reports "no rows" as error PGRST116 — that is
      // not-found, not a load failure (error screen + retry is wrong).
      if (listingErr?.code === 'PGRST116') { setNotFound(true); return }
      if (listingErr) throw listingErr
      if (!listing) { setNotFound(true); return }

        const allowed = isAdmin || isModerator || listing.owner_id === profile?.id || listing.submitted_by === profile?.id
        setCanEdit(allowed)
        setCategories(cats || [])
        setOriginal(listing)
        const serverForm = {
          name: listing.name || '',
          name_mm: listing.name_mm || '',
          description: listing.description || '',
          description_mm: listing.description_mm || '',
          category_id: listing.category_id || '',
          business_type: listing.business_type || '',
          city: listing.city || '',
          township: listing.township || '',
          ward: listing.ward || '',
          address: listing.address || '',
          address_mm: listing.address_mm || '',
          // S11 (v9.17): same dynamic phone list as Submit (up to 5) —
          // the edit form used to show only phone_1/phone_2, silently
          // dropping phone_3..5 on every save.
          phones: (() => {
            const saved = [listing.phone_1, listing.phone_2, listing.phone_3, listing.phone_4, listing.phone_5].filter(Boolean)
            return saved.length > 0 ? saved : ['']
          })(),
          viber: listing.viber || '',
          telegram: listing.telegram || '',
          whatsapp: listing.whatsapp || '',
          facebook: listing.facebook || '',
          website: listing.website || '',
          logo_url: listing.logo_url || '',
          cover_url: listing.cover_url || '',
          latitude: listing.latitude?.toString() || '',
          longitude: listing.longitude?.toString() || '',
          gallery: listing.images || [],   // load existing gallery images
          hours: listing.hours || null,
        }
        // A draft is the user's latest typing — it wins over the server
        // row (the user was mid-edit when the app was evicted).
        const draft = loadDraft(draftKey('edit', id))
        if (draft?.form) {
          setForm({ ...serverForm, ...draft.form })
          setDraftRestored(true)
        } else {
          setForm(serverForm)
          setDraftRestored(false)
        }
        setDraftMode(false)
    } catch (e) {
      console.warn(e)
      // v9.17 (Issue 2c): the fetch failed, but a draft exists — render
      // the form from the draft with an amber banner + Retry instead of
      // the full error screen. No draft → keep the error screen.
      const draft = loadDraft(draftKey('edit', id))
      if (draft?.form) {
        setForm(draft.form)
        setCategories([])
        // E5 (v9.20): the server row (owner_id / submitted_by) failed to
        // load and the draft records no author, so ownership cannot be
        // checked here. Admins/moderators may edit any listing, so only
        // they get the draft form; anyone else keeps the denial (with a
        // Retry — see the !canEdit render below) until a reload proves
        // ownership. The save itself is RLS-gated either way, but the UI
        // must not grant edit access on an unchecked draft.
        setCanEdit(isAdmin || isModerator)
        setDraftMode(true)
        setDraftRestored(true)
      } else {
        setLoadError(true)
      }
    }
  }

  // Draft autosave (debounced ~500 ms) on every form change.
  useEffect(() => {
    if (!form) return
    if (!saveDraftDebounced.current) {
      saveDraftDebounced.current = debounce(f => saveDraft(draftKey('edit', id), f), 500)
    }
    saveDraftDebounced.current(form)
  }, [form, id])

  useEffect(() => {
    // Don't decide canEdit until the auth/profile load settles: profile
    // is null on the first run, so canEdit was false and the owner saw a
    // flash of the "no permission" screen before the profile arrived.
    // v9.19: authLoading alone is NOT enough — the 5 s AuthContext
    // safety net used to force it false while fetchProfile was still
    // in flight, so the denial flashed at ~5 s and vanished when the
    // profile arrived. Wait for profileLoading too; the denial below
    // then renders only after auth+profile resolved AND the user is
    // confirmed unauthorized.
    if (authLoading || profileLoading) return
    load()
  }, [id, profile, authLoading, profileLoading])

  function set(key, value) { setForm(f => ({ ...f, [key]: value })) }

  // S12 (v9.17): same business-type picker as Submit (was missing from
  // the edit form, so business_type could never be changed after submit).
  const BUSINESS_TYPES = [
    { value: 'shop',    emoji: '🏪', label: lang === 'mm' ? 'ဆိုင်' : 'Shop',       desc: lang === 'mm' ? 'လူကိုယ်တိုင် လာရောက်' : 'Walk-in' },
    { value: 'service', emoji: '🛠',  label: lang === 'mm' ? 'ဝန်ဆောင်မှု' : 'Service', desc: lang === 'mm' ? 'ဖုန်း / အွန်လိုင်း' : 'Phone/Online' },
    { value: 'home',    emoji: '🏠', label: lang === 'mm' ? 'အိမ်မှ' : 'Home-based', desc: lang === 'mm' ? 'အိမ်မှ လုပ်ငန်း' : 'From home' },
  ]

  // S11 (v9.17): dynamic phone list (up to 5), same as Submit.
  function updatePhone(idx, value) { set('phones', (form.phones || []).map((p, i) => i === idx ? value : p)) }
  function addPhone() { if ((form.phones || []).length < 5) set('phones', [...(form.phones || []), '']) }
  function removePhone(idx) { if ((form.phones || []).length > 1) set('phones', (form.phones || []).filter((_, i) => i !== idx)) }

  // Max 5 photos per listing: logo(1) + cover(1) + gallery(max 3)
  const MAX_GALLERY = 3
  const MAX_TOTAL   = 5

  function photoCount() {
    return (form?.logo_url ? 1 : 0) + (form?.cover_url ? 1 : 0) + (form?.gallery || []).length
  }

  async function handleLogoUpload(file) {
    if (photoCount() >= MAX_TOTAL) return
    setLogoUploading(true)
    try {
      const url = await uploadImage(file, 'listings/logos')
      set('logo_url', url)
    } catch (err) {
      console.warn('Logo upload failed:', err)
      showError('Logo တင်မရပါ — ထပ်ကြိုးစားပါ')
    } finally {
      setLogoUploading(false)
    }
  }

  async function handleCoverUpload(file) {
    if (photoCount() >= MAX_TOTAL) return
    setCoverUploading(true)
    try {
      const url = await uploadImage(file, 'listings/covers')
      set('cover_url', url)
    } catch (err) {
      console.warn('Cover upload failed:', err)
      showError('Cover ပုံ တင်မရပါ — ထပ်ကြိုးစားပါ')
    } finally {
      setCoverUploading(false)
    }
  }

  const [galleryUploading, setGalleryUploading] = useState(false)

  async function handleGalleryUpload(file) {
    if ((form?.gallery || []).length >= MAX_GALLERY || photoCount() >= MAX_TOTAL) return
    setGalleryUploading(true)
    try {
      const url = await uploadImage(file, 'listings/gallery')
      set('gallery', [...(form?.gallery || []), url])
    } catch (err) {
      console.warn('Gallery upload failed:', err)
      showError('ပုံ တင်မရပါ — ထပ်ကြိုးစားပါ')
    } finally {
      setGalleryUploading(false)
    }
  }

  function removeGalleryPhoto(idx) {
    const url = (form?.gallery || [])[idx]
    if (url) setRemovedPhotos(r => [...r, { kind: 'gallery', value: url, index: idx }])
    set('gallery', (form?.gallery || []).filter((_, i) => i !== idx))
  }

  function removeLogo() {
    if (form?.logo_url) setRemovedPhotos(r => [...r, { kind: 'logo', value: form.logo_url }])
    set('logo_url', '')
  }

  function removeCover() {
    if (form?.cover_url) setRemovedPhotos(r => [...r, { kind: 'cover', value: form.cover_url }])
    set('cover_url', '')
  }

  // B17: restore the most recently removed photo (undo before Save).
  function restoreLastRemoved() {
    if (removedPhotos.length === 0) return
    const last = removedPhotos[removedPhotos.length - 1]
    if (last.kind === 'logo') set('logo_url', last.value)
    else if (last.kind === 'cover') set('cover_url', last.value)
    else set('gallery', g => {
      const next = [...(g || [])]
      next.splice(Math.min(last.index, next.length), 0, last.value)
      return next
    })
    setRemovedPhotos(prev => prev.slice(0, -1))
  }

  function getMyLocation() {
    if (!navigator.geolocation) { showError('မြေပုံပေါ်က နေရာ ရှာမရပါ — မြေပုံပေါ်မှာ ရွေးပေးပါ'); return }
    setLocationLoading(true)
    navigator.geolocation.getCurrentPosition(pos => {
      set('latitude', pos.coords.latitude.toFixed(7))
      set('longitude', pos.coords.longitude.toFixed(7))
      setLocationLoading(false)
    }, () => {
      setLocationLoading(false)
      showError('မြေပုံပေါ်က နေရာ ရှာမရပါ — မြေပုံပေါ်မှာ ရွေးပေးပါ')
    }, { timeout: 10000, maximumAge: 60000 })
  }

  async function handleSave(e) {
    if (e) e.preventDefault()
    setFieldErrors({})
    if (!canEdit) { showError('ဤလုပ်ငန်းကို ပြင်ဆင်ခွင့် မရှိပါ'); return }
    // Myanmar-only trap: a listing with only name_mm must be saveable.
    // Require a name in EITHER language, never English alone.
    if (!form?.name?.trim() && !form?.name_mm?.trim()) {
      setFieldErrors({ name: 'လုပ်ငန်းအမည် (မြန်မာ သို့မဟုတ် English) တစ်ခု ထည့်ပါ' })
      showError('လုပ်ငန်းအမည် (မြန်မာ သို့မဟုတ် English) တစ်ခု ထည့်ပါ')
      return
    }
    // parseFloat('abc') is NaN, and NaN JSON-serializes to null — the old
    // code silently erased the pin with no warning. Reject non-numeric
    // coordinates, then run the shared listing validation.
    const lat = form.latitude ? parseFloat(form.latitude) : null
    const lng = form.longitude ? parseFloat(form.longitude) : null
    if ((form.latitude && Number.isNaN(lat)) || (form.longitude && Number.isNaN(lng))) {
      setFieldErrors({ coords: 'Latitude/Longitude သည် ဂဏန်း ဖြစ်ရမည်' })
      showError('Latitude/Longitude သည် ဂဏန်း ဖြစ်ရမည်')
      return
    }
    const validation = validateListing({
      name: form.name,
      name_mm: form.name_mm,
      category_id: form.category_id,
      phones: form.phones,
      website: form.website,
      latitude: lat,
      longitude: lng,
    })
    if (!validation.isValid) {
      const fe = {}
      for (const e of validation.errors) {
        if (e.includes('အမည်')) fe.name = e
        else if (e.includes('အမျိုးအစား')) fe.category = e
        else if (e.includes('ဖုန်း')) fe.phone = e
        else if (e.includes('ဝဘ်ဆိုက်')) fe.website = e
        else if (e.includes('Latitude') || e.includes('Longitude')) fe.coords = e
      }
      setFieldErrors(fe)
      showError(validation.errors.join(' '))
      return
    }
    setSaving(true)

    const { gallery, phones, ...formWithoutGallery } = form
    // Phones are stored phone_1..phone_5 (Submit pattern, Latin digits);
    // a removed phone must clear its column, so write all five.
    const phoneColumns = {}
    for (let i = 0; i < 5; i++) phoneColumns['phone_' + (i + 1)] = (phones || [])[i] ? toLatinDigits((phones || [])[i]) : null
    const updates = {
      ...formWithoutGallery,
      ...phoneColumns,
      images: gallery || [],                             // save gallery as images[]
      latitude: lat,
      longitude: lng,
      updated_at: new Date().toISOString(),
    }

    const { error } = await supabase.from('listings').update(updates).eq('id', id)
    if (error) {
      console.error('Save listing failed:', error)
      showError(error.message || 'သိမ်းမရပါ — ထပ်ကြိုးစားပါ')
      setSaving(false)
      return
    }

    // Audit log with diff (best-effort — a log failure must not fake a save failure)
    try {
      await log({
        action: 'update',
        table: 'listings',
        id,
        name: form.name,
        before: original,
        after: { ...original, ...updates },
      })
    } catch (logErr) { console.warn('Audit log failed:', logErr) }

    setSaved(true)
    setRemovedPhotos([])
    saveDraftDebounced.current?.cancel?.()
    clearDraft(draftKey('edit', id))
    setDraftRestored(false)
    setDraftMode(false)
    showSuccess('သိမ်းပြီးပါပြီ')
    setSaving(false)
    setTimeout(() => setSaved(false), 2500)
    // Refresh original snapshot
    setOriginal(prev => ({ ...prev, ...updates }))
    // v9.19: land on the updated detail page at once — staying here
    // made the user go back and watch the detail page reload with a
    // full-screen spinner. Pass the saved row in router state so the
    // detail page renders it instantly (replace: true — no dead edit
    // page left on the back stack).
    navigate(`/directory/${id}`, { state: { listing: { ...original, ...updates } }, replace: true })
  }

  if (loadError) return (
    <div className="flex flex-col items-center justify-center min-h-[60dvh] px-8 text-center space-y-3">
      <p className="text-sm text-red-400 font-myanmar">Data တင်ရာတွင် အမှားဖြစ်သွားသည်</p>
      <button onClick={() => load()} className="btn-primary text-sm px-5 py-2.5">ပြန်ကြိုးစားမည်</button>
      <button onClick={() => navigate('/directory')} className="btn-ghost text-sm">ပြန်သွားမည်</button>
    </div>
  )

  if (notFound) return (
    <div className="flex flex-col items-center justify-center min-h-[60dvh] px-8 text-center space-y-3">
      <p className="text-5xl">😶</p>
      <p className="text-white/60 font-myanmar">ဤလုပ်ငန်း မရှိတော့ပါ</p>
      <button onClick={() => navigate('/directory')} className="btn-primary text-sm px-5 py-2.5">Directory သို့</button>
    </div>
  )

  if (!form || authLoading || profileLoading) return (
    <div className="flex items-center justify-center min-h-[60dvh]">
      <div className="w-8 h-8 border-2 border-brand-400 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  if (!canEdit) return (
    <div className="flex flex-col items-center justify-center min-h-[60dvh] px-8 text-center">
      <span className="text-4xl mb-4">🔒</span>
      <p className="text-white/60 font-myanmar">ဤလုပ်ငန်းကို ပြင်ဆင်ခွင့် မရှိပါ</p>
      {/* E5: in draftMode the denial may only mean ownership could not be
          verified (server load failed) — offer a Retry that re-fetches
          the row and decides properly, instead of a dead end. */}
      {draftMode && (
        <button onClick={() => load()} className="btn-primary mt-4 text-sm px-4 py-2">ပြန်ကြိုးစားမည်</button>
      )}
      <button onClick={() => goBackOrHome(navigate, '/directory')} className="btn-ghost mt-4 text-sm">ပြန်သွားမည်</button>
    </div>
  )

  return (
    <div className="pb-10">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#140020] sticky top-[var(--header-h)] z-40 border-b border-white/8">
        <div className="flex items-center gap-3">
          <button onClick={() => goBackOrHome(navigate, '/directory')} className="w-9 h-9 rounded-xl bg-white/8 flex items-center justify-center" aria-label="Back">
            <ArrowLeft size={18} className="text-white" />
          </button>
          <div>
            <h1 className="font-display font-bold text-sm text-white">လုပ်ငန်းပြင်မည်</h1>
            <p className="text-[10px] text-white/60 truncate max-w-[180px]">{original?.name}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => document.getElementById('edit-listing-form')?.requestSubmit()}
          disabled={saving}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-display font-semibold transition-all ${
            saved ? 'bg-green-500/20 border border-green-500/40 text-green-400' : 'btn-primary'
          }`}
        >
          {saving
            ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            : saved
            ? <><span>✓</span> သိမ်းပြီးပါပြီ</>
            : <><Save size={14} /> သိမ်းမည်</>
          }
        </button>
      </div>

      <form id="edit-listing-form" onSubmit={handleSave} noValidate className="px-4 space-y-5 pt-4">

        {/* v9.17 (Issue 2): a draft was restored — the user's unsaved
            typing survived the app switch. In draftMode the server load
            itself failed, so this IS the data (Retry re-fetches). */}
        {(draftRestored || draftMode) && (
          <div className={`flex items-center justify-between rounded-xl border px-3 py-2 ${draftMode ? 'bg-amber-500/10 border-amber-500/25' : 'bg-brand-600/10 border-brand-400/25'}`}>
            <p className="text-[11px] text-amber-300 font-myanmar">
              {draftMode ? 'Data ပြန်တင်မရပါ — draft ပြနေသည်' : 'မသိမ်းရသေး draft ပြန်ရသည်'}
            </p>
            {draftMode && (
              <button type="button" onClick={() => load()} className="text-[11px] font-bold text-amber-300 underline">ပြန်ကြိုးစားမည်</button>
            )}
          </div>
        )}

        {/* Photos — max 5 total (logo + cover + gallery max 3) */}
        <div className="space-y-3">
          {/* Photo counter */}
          <div className="flex items-center justify-between">
            <label className="text-xs text-white/50">ပုံများ</label>
            <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
              photoCount() >= MAX_TOTAL
                ? 'bg-red-500/15 border-red-500/30 text-red-400'
                : 'bg-white/8 border-white/10 text-white/50'
            }`}>
              {photoCount()} / {MAX_TOTAL} ပုံ
            </span>
          </div>

          {/* B17: a removed photo is only gone after Save — undo restores it. */}
          {removedPhotos.length > 0 && (
            <div className="flex items-center justify-between rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2">
              <p className="text-[11px] text-amber-300 font-myanmar">ပုံ {removedPhotos.length} ခု ဖျက်ထားသည် (မသိမ်းရသေး)</p>
              <button type="button" onClick={restoreLastRemoved} className="text-[11px] font-bold text-amber-300 underline">ပြန်ယူမည်</button>
            </div>
          )}

          {/* Logo + Cover */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] text-white/60 mb-1.5">Logo (1 ပုံ)</label>
              {form.logo_url ? (
                <div className="relative h-24">
                  <img src={form.logo_url} alt={form.name_mm || form.name || 'Logo'} className="w-full h-full rounded-2xl object-contain bg-white/5 border border-white/10" />
                  <button type="button" onClick={removeLogo} aria-label="Logo ဖျက်မည်" className="absolute -top-2 -right-2 w-7 h-7 btn-danger rounded-full flex items-center justify-center text-white text-xs">✕</button>
                </div>
              ) : (
                <ImageUploader onUpload={handleLogoUpload} loading={logoUploading} label={photoCount() >= MAX_TOTAL ? 'Limit ပြည့်' : 'Logo တင်မည်'} />
              )}
            </div>
            <div>
              <label className="block text-[10px] text-white/60 mb-1.5">Cover (1 ပုံ)</label>
              {form.cover_url ? (
                <div className="relative h-24">
                  <img src={form.cover_url} alt={form.name_mm || form.name || 'Cover'} className="w-full h-full rounded-2xl object-cover border border-white/10" />
                  <button type="button" onClick={removeCover} aria-label="Cover ဖျက်မည်" className="absolute -top-2 -right-2 w-7 h-7 btn-danger rounded-full flex items-center justify-center text-white text-xs">✕</button>
                </div>
              ) : (
                <ImageUploader onUpload={handleCoverUpload} loading={coverUploading} label={photoCount() >= MAX_TOTAL ? 'Limit ပြည့်' : 'Cover တင်မည်'} />
              )}
            </div>
          </div>

          {/* Gallery (max 3 extra) */}
          <div>
            <label className="block text-[10px] text-white/60 mb-1.5">Gallery (max {MAX_GALLERY} ပုံ)</label>
            <div className="grid grid-cols-3 gap-2">
              {(form.gallery || []).map((url, i) => (
                <div key={i} className="relative aspect-square">
                  <img src={url} alt={form.name_mm || form.name || 'ပုံ'} className="w-full h-full rounded-xl object-cover border border-white/10" />
                  <button
                    type="button"
                    onClick={() => removeGalleryPhoto(i)}
                    aria-label="ပုံ ဖျက်မည်"
                    className="absolute -top-1.5 -right-1.5 w-7 h-7 btn-danger rounded-full flex items-center justify-center text-white text-xs"
                  >✕</button>
                </div>
              ))}
              {(form.gallery || []).length < MAX_GALLERY && photoCount() < MAX_TOTAL && (
                <label className="aspect-square flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 hover:border-brand-400/40 cursor-pointer transition-colors">
                  <span className="text-xl text-white/60">+</span>
                  <span className="text-[11px] text-white/60 mt-0.5">ထပ်ထည့်</span>
                  <input type="file" accept="image/*" className="hidden" onChange={e => { if (e.target.files?.[0]) handleGalleryUpload(e.target.files[0]) }} />
                </label>
              )}
              {photoCount() >= MAX_TOTAL && (
                <div className="aspect-square flex items-center justify-center rounded-xl border border-red-500/20 bg-red-500/5">
                  <p className="text-[9px] text-red-400/70 text-center px-2 font-myanmar">ပုံ limit ပြည့်ပြီ</p>
                </div>
              )}
            </div>
            <p className="text-[9px] text-white/60 mt-1.5">ပုံ အများဆုံး {MAX_TOTAL} ပုံသာ တင်နိုင်ပါသည်</p>
          </div>
        </div>

        {/* Basic — name in EITHER language is enough (Myanmar-only listings must save).
            The * sits on the shared group label, never on one language alone. */}
        <p className="text-xs text-white/50 mb-1.5">လုပ်ငန်းအမည် <span className="text-brand-400">*</span> <span className="text-white/60 font-normal">(မြန်မာ သို့မဟုတ် English တစ်ခု)</span></p>
        <Field label="လုပ်ငန်းအမည် (မြန်မာ)" error={fieldErrors.name}>
          <input type="text" value={form.name_mm} onChange={e => set('name_mm', e.target.value)} className={'input-dark font-myanmar' + (fieldErrors.name ? ' border-red-500/60' : '')} />
        </Field>
        <Field label="လုပ်ငန်းအမည် (English)">
          <input type="text" value={form.name} onChange={e => set('name', e.target.value)} className={'input-dark' + (fieldErrors.name ? ' border-red-500/60' : '')} />
        </Field>
        <p className="text-[10px] text-white/60 font-myanmar -mt-2">အမည် တစ်ခု (မြန်မာ သို့မဟုတ် English) ရှိရမည်</p>
        <Field label="အမျိုးအစား" required error={fieldErrors.category}>
          {categoriesError && categories.length === 0 && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 mb-2 flex items-center justify-between gap-2">
              <p className="text-xs text-red-300 font-myanmar">အမျိုးအစားများ တင်မရသေးပါ</p>
              <button type="button" onClick={retryCategories} className="text-xs text-red-200 underline font-myanmar flex-shrink-0">ပြန်ကြိုးစားမည်</button>
            </div>
          )}
          {/* B18: same category search as Submit — a flat list of every
              category is unusable once there are many. */}
          {categories.length > 8 && (
            <div className="relative mb-2">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
              <input
                type="text"
                value={catSearch}
                onChange={e => setCatSearch(e.target.value)}
                className="input-dark pl-9 w-full"
                placeholder={lang === 'mm' ? 'Category ရှာရန်...' : 'Search category...'}
              />
              {catSearch && (
                <button type="button" onClick={() => setCatSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white">
                  <X size={14} />
                </button>
              )}
            </div>
          )}
          <select value={form.category_id} onChange={e => set('category_id', e.target.value)} className={'select-dark' + (fieldErrors.category ? ' border-red-500/60' : '')}>
            <option value="">— ရွေးချယ်ရန် —</option>
            {(() => {
              const q = catSearch.trim().toLowerCase()
              const matches = q
                ? categories.filter(c => (c.name_mm || '').toLowerCase().includes(q) || (c.name || '').toLowerCase().includes(q))
                : categories
              // v9.48 (Submit parity): a sub-category match must keep
              // its parent visible, and the current selection must
              // never vanish while searching (it rendered blank).
              const ancestorsOf = (cat) => {
                const chain = []
                let cur = cat
                while (cur?.parent_id) {
                  const parent = categories.find(x => x.id === cur.parent_id)
                  if (!parent) break
                  chain.push(parent)
                  cur = parent
                }
                return chain
              }
              const selected = categories.find(c => c.id === form.category_id)
              const seed = selected ? [...matches, selected] : matches
              const filtered = q
                ? [...new Map([...seed, ...seed.flatMap(c => ancestorsOf(c))].map(c => [c.id, c])).values()]
                : categories
              const parents = filtered.filter(c => !c.parent_id)
              return parents.map(parent => {
                const subs = filtered.filter(c => c.parent_id === parent.id)
                if (subs.length === 0) {
                  return <option key={parent.id} value={parent.id}>{parent.icon} {parent.name_mm || parent.name}</option>
                }
                return (
                  <optgroup key={parent.id} label={(parent.icon || '') + ' ' + (parent.name_mm || parent.name)}>
                    {/* SB7/E9 (v9.20): the parent itself is selectable — a
                        listing can be filed directly under a parent category,
                        not only under its sub-categories. */}
                    <option key={parent.id} value={parent.id}>{parent.icon} {parent.name_mm || parent.name} (အမျိုးအစားခွဲ မရှိ)</option>
                    {subs.map(sub => (
                      <option key={sub.id} value={sub.id}>  {sub.icon} {sub.name_mm || sub.name}</option>
                    ))}
                  </optgroup>
                )
              })
            })()}
            {catSearch.trim() && categories.filter(c => (c.name_mm || '').toLowerCase().includes(catSearch.trim().toLowerCase()) || (c.name || '').toLowerCase().includes(catSearch.trim().toLowerCase())).length === 0 && (
              <option value="" disabled>{lang === 'mm' ? 'ရှာတွေ့မှု မရှိ' : 'No matches'}</option>
            )}
          </select>
        </Field>
        {/* S12 (v9.17): business-type picker, same as Submit. */}
        <Field label={lang === 'mm' ? 'လုပ်ငန်းအမျိုးအစား' : 'Business type'}>
          <div className="grid grid-cols-3 gap-2">
            {BUSINESS_TYPES.map(opt => (
              <button
                key={opt.value}
                type="button"
                onClick={() => set('business_type', opt.value)}
                className={
                  'p-2.5 rounded-xl border text-center transition-colors ' +
                  (form.business_type === opt.value
                    ? 'bg-brand-600/50 border-brand-400/60 text-brand-200'
                    : 'bg-white/5 border-white/10 text-white/50')
                }
              >
                <p className="text-lg leading-none mb-1">{opt.emoji}</p>
                <p className="text-xs font-semibold leading-tight">{opt.label}</p>
                <p className="text-[9px] text-white/60 mt-0.5 leading-tight">{opt.desc}</p>
              </button>
            ))}
          </div>
        </Field>
        <Field label="ဖော်ပြချက် (မြန်မာ)">
          <textarea value={form.description_mm} onChange={e => set('description_mm', e.target.value)} className="input-dark font-myanmar resize-none h-24" />
        </Field>
        <Field label="ဖော်ပြချက် (English)">
          <textarea value={form.description} onChange={e => set('description', e.target.value)} className="input-dark resize-none h-24" />
        </Field>

        {/* Admin-only: status */}
        {(isAdmin || isModerator) && (
          <div className="border border-amber-500/20 rounded-2xl p-4 space-y-3 bg-amber-500/5">
            <p className="text-xs text-amber-400 font-display font-semibold uppercase tracking-wider">Admin Controls</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Status">
                <select
                  value={original?.status || 'pending'}
                  disabled={adminFieldSaving}
                  onChange={async e => {
                    if (adminFieldSaving) return
                    setAdminFieldSaving(true)
                    const newStatus = e.target.value
                    const prevStatus = original?.status
                    setOriginal(p => ({ ...p, status: newStatus }))
                    // E8 (v9.20): approve through the shared path — approving
                    // here must do exactly what AdminPage handleApprove does
                    // (status + Cherry verification), not status alone.
                    const { error } = await supabase.from('listings').update(buildListingStatusUpdate(newStatus)).eq('id', id)
                    if (error) {
                      console.error('Status update failed:', error)
                      showError('Status ပြောင်းမရပါ')
                      setOriginal(p => ({ ...p, status: prevStatus }))
                      setAdminFieldSaving(false)
                      return
                    }
                    try {
                      await log({ action: newStatus === 'approved' ? 'approve' : 'reject', table: 'listings', id, name: form.name, before: { status: prevStatus }, after: { status: newStatus } })
                    } catch (logErr) { console.warn('Audit log failed:', logErr) }
                    setAdminFieldSaving(false)
                  }}
                  className="input-dark"
                >
                  <option value="pending">pending</option>
                  <option value="approved">approved</option>
                  <option value="rejected">rejected</option>
                  <option value="suspended">suspended</option>
                </select>
              </Field>
              <Field label="Featured">
                <select
                  value={original?.is_featured ? 'yes' : 'no'}
                  disabled={adminFieldSaving}
                  onChange={async e => {
                    if (adminFieldSaving) return
                    setAdminFieldSaving(true)
                    const val = e.target.value === 'yes'
                    const prev = original?.is_featured
                    setOriginal(p => ({ ...p, is_featured: val }))
                    const { error } = await supabase.from('listings').update({ is_featured: val }).eq('id', id)
                    if (error) {
                      console.error('Featured update failed:', error)
                      showError(error.message || 'Featured ပြောင်းမရပါ')
                      setOriginal(p => ({ ...p, is_featured: prev }))
                    }
                    setAdminFieldSaving(false)
                  }}
                  className="input-dark"
                >
                  <option value="no">No</option>
                  <option value="yes">Yes ⭐</option>
                </select>
              </Field>
            </div>
          </div>
        )}

        {/* Location */}
        <div className="border-t border-white/8 pt-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-white/60 font-display font-semibold uppercase tracking-wider">တည်နေရာ</p>
            <div className="flex items-center gap-3">
              <button type="button" onClick={getMyLocation} disabled={locationLoading} className="flex items-center gap-1.5 text-xs text-brand-300 hover:text-brand-200 transition-colors">
                <MapPin size={12} /> {locationLoading ? 'ရှာနေသည်...' : 'မြေပုံပေါ်က နေရာ ရယူမည်'}
              </button>
              <button type="button" onClick={() => setShowMapPicker(true)} className="flex items-center gap-1.5 text-xs text-brand-300 hover:text-brand-200 transition-colors">
                <MapPin size={12} /> မြေပုံမှ ရွေးမည်
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="မြို့">
              <select value={form.city} onChange={e => set('city', e.target.value)} className="select-dark">
                {/* E10 (v9.20): an empty option — a listing with no city
                    used to render a blank select with no way back. */}
                <option value="">— ရွေးပါ —</option>
                {(config.cities || []).map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Township">
              <input type="text" value={form.township} onChange={e => set('township', e.target.value)} className="input-dark" />
            </Field>
          </div>
          <div className="mt-3 space-y-3">
            <Field label="ရပ်ကွက်">
              <input type="text" value={form.ward} onChange={e => set('ward', e.target.value)} className="input-dark font-myanmar" />
            </Field>
            <Field label="လိပ်စာ (မြန်မာ)">
              <input type="text" value={form.address_mm} onChange={e => set('address_mm', e.target.value)} className="input-dark font-myanmar" />
            </Field>
            {(form.latitude || form.longitude) ? (
              <>
              <div className="flex gap-2">
                <Field label="Latitude">
                  <input type="text" value={form.latitude} onChange={e => set('latitude', e.target.value)} className={'input-dark' + (fieldErrors.coords ? ' border-red-500/60' : '')} />
                </Field>
                <Field label="Longitude">
                  <input type="text" value={form.longitude} onChange={e => set('longitude', e.target.value)} className={'input-dark' + (fieldErrors.coords ? ' border-red-500/60' : '')} />
                </Field>
              </div>
              {fieldErrors.coords && <p className="text-xs text-red-400 mt-1 font-myanmar">{fieldErrors.coords}</p>}
              </>
            ) : (
              <p className="text-[11px] text-white/60 font-myanmar">တည်နေရာ မသတ်မှတ်ရသေးပါ — မြေပုံပေါ်က နေရာ သို့မဟုတ် မြေပုံမှ ရွေးပါ</p>
            )}
          </div>
        </div>

        {/* Contact */}
        <div className="border-t border-white/8 pt-4">
          <p className="text-xs text-white/60 mb-3 font-display font-semibold uppercase tracking-wider">ဆက်သွယ်ရေး</p>
          <div className="space-y-3">
            {/* S11 (v9.17): dynamic phone list (up to 5), same as Submit. */}
            <div className="space-y-2">
              <label className="block text-xs text-white/50">ဖုန်းနံပါတ်များ</label>
              {(form.phones || ['']).map((phone, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    type="tel"
                    value={phone}
                    onChange={e => updatePhone(idx, e.target.value)}
                    className={'input-dark flex-1' + (fieldErrors.phone ? ' border-red-500/60' : '')}
                    placeholder={'ဖုန်း ' + (idx + 1) + ' (09xxxxxxxxx)'}
                  />
                  {(form.phones || []).length > 1 && (
                    <button type="button" onClick={() => removePhone(idx)} className="w-10 h-10 rounded-xl btn-danger flex items-center justify-center transition-colors">
                      <Minus size={16} />
                    </button>
                  )}
                  {idx === (form.phones || []).length - 1 && (form.phones || []).length < 5 && (
                    <button type="button" onClick={addPhone} className="w-10 h-10 rounded-xl bg-brand-600/20 text-brand-300 flex items-center justify-center hover:bg-brand-600/30 transition-colors">
                      <Plus size={16} />
                    </button>
                  )}
                </div>
              ))}
              {fieldErrors.phone && <p className="text-xs text-red-400 mt-1 font-myanmar">{fieldErrors.phone}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Viber"><input type="tel" value={form.viber} onChange={e => set('viber', e.target.value)} className="input-dark" /></Field>
              <Field label="WhatsApp"><input type="tel" value={form.whatsapp} onChange={e => set('whatsapp', e.target.value)} className="input-dark" /></Field>
            </div>
            <Field label="Telegram"><input type="text" value={form.telegram} onChange={e => set('telegram', e.target.value)} className="input-dark" placeholder="@username" /></Field>
            <Field label="Facebook"><input type="url" value={form.facebook} onChange={e => set('facebook', e.target.value)} className="input-dark" placeholder="https://facebook.com/..." /></Field>
            <Field label="Website" error={fieldErrors.website}><input type="url" value={form.website} onChange={e => set('website', e.target.value)} className={'input-dark' + (fieldErrors.website ? ' border-red-500/60' : '')} placeholder="https://..." /></Field>
          </div>
        </div>

        {/* Business Hours */}
        <div className="border-t border-white/8 pt-4">
          <p className="text-xs text-white/60 mb-3 font-display font-semibold uppercase tracking-wider">
            {lang === 'mm' ? 'ဖွင့်ချိန်' : 'Business Hours'}
          </p>
          <BusinessHoursEditor value={form.hours} onChange={h => set('hours', h)} lang={lang} />
        </div>

        {/* B37: audit log link lives at the very bottom of the form now,
            not between Business Hours and Save. */}
        <div className="border-t border-white/8 pt-4 pb-2 flex items-center justify-between">
          <p className="text-xs text-white/60 font-myanmar">ပြောင်းလဲမှုမှတ်တမ်း ကြည့်ရန်</p>
          <button type="button" onClick={() => navigate(`/admin?tab=audit&target=${id}`)} className="text-xs text-brand-300 hover:text-brand-200 transition-colors">
            Audit Log →
          </button>
        </div>

        {/* S13 (v9.17): bottom Save button mirroring Submit's — the form
            is long and the header Save scrolls away. */}
        <button
          type="submit"
          disabled={saving}
          className="btn-primary w-full disabled:opacity-50"
        >
          {saving ? (
            <span className="flex items-center justify-center gap-2">
              <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              သိမ်းနေသည်...
            </span>
          ) : saved ? '✓ သိမ်းပြီးပါပြီ' : 'သိမ်းမည်'}
        </button>

      </form>

      {showMapPicker && (
        <LocationPicker
          onSelect={(latLng) => {
            set('latitude', latLng.lat.toFixed(7))
            set('longitude', latLng.lng.toFixed(7))
            setShowMapPicker(false)
          }}
          onClose={() => setShowMapPicker(false)}
        />
      )}
    </div>
  )
}