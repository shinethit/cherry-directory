import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Save, CalendarDays, MapPin, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { withTimeout } from '../lib/withTimeout'
import { useAuth } from '../contexts/AuthContext'
import { useLang } from '../contexts/LangContext'
import { useSEO } from '../hooks/useSEO'
import { useAuditLog } from '../hooks/useAuditLog'
import { uploadImage } from '../lib/cloudinary'
import { ImageUploader } from '../components/UI'
import { confirmDialog } from '../lib/confirmDialog'
import { localInputToMMT, mmtInputFromStored } from '../lib/myanmarDate'
import { goBackOrHome } from '../lib/navigation'
import { showError, showSuccess } from '../lib/toast'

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

const BLANK = {
  title: '', title_mm: '', content: '', content_mm: '',
  event_start: '', event_end: '', event_location: '',
  cover_url: '', status: 'published', is_pinned: false,
  category_id: '',
}

export default function EventFormPage() {
  const { id } = useParams()        // undefined = create, uuid = edit
  const navigate = useNavigate()
  const { profile, isAdmin, isModerator, user, isLoggedIn, loading: authLoading } = useAuth()
  const { lang } = useLang()
  const { log } = useAuditLog()
  useSEO({ title: id ? 'Edit Event' : 'Create Event' })

  const isEdit = !!id
  const [original, setOriginal] = useState(null)
  const [categories, setCategories] = useState([])
  const [catError, setCatError] = useState(false)
  const [form, setForm] = useState(BLANK)
  const [coverUploading, setCoverUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [canEdit, setCanEdit] = useState(false)
  // EF5 (v9.20): the post-save navigate timer must not fire after the
  // user navigated away — cleared on unmount.
  const saveTimerRef = useRef(null)
  useEffect(() => () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current) }, [])

  // EF4 (v9.20): the categories query used to hang silently (no timeout,
  // no error) leaving the category select empty. withTimeout + error
  // state + retry.
  async function loadCategories() {
    setCatError(false)
    try {
      const { data, error } = await withTimeout(supabase.from('categories').select('*').eq('type', 'event'), 30000, 'Event categories')
      if (error) throw error
      setCategories(data || [])
    } catch (e) {
      console.warn('Event categories error:', e)
      setCatError(true)
    }
  }

  // Safe back (S9): shared goBackOrHome — deep-link visitors go to the
  // Calendar instead of being ejected out of the app.
  function goBack() {
    goBackOrHome(navigate, '/calendar')
  }

  useEffect(() => {
    // Wait for the role to load — redirecting before it is known would
    // bounce a legitimate admin/mod to /calendar.
    if (authLoading) return
    // Guests must not see the form at all (it used to render and report a
    // false "✓ Saved" on submit).
    if (!isLoggedIn) { showError('အကောင့်ဝင်မှ Event ထည့်နိုင်မည်'); navigate('/login'); return }
    loadCategories()

    if (isEdit) {
      supabase.from('posts').select('*').eq('id', id).single().then(({ data, error }) => {
        // v9.48: a failed load used to leave canEdit false and the
        // page blank forever (no retry, no back). Say so and leave.
        if (error) { showError('Event တင်မရသေးပါ — ပြန်ကြိုးစားမည်'); navigate('/calendar'); return }
        if (!data) { navigate('/calendar'); return }
        // Permission: admin, mod, or author
        const allowed = isAdmin || isModerator || data.author_id === user?.id
        setCanEdit(allowed)
        if (!allowed) { navigate('/calendar'); return }
        setOriginal(data)
        setForm({
          title:          data.title || '',
          title_mm:       data.title_mm || '',
          content:        data.content || '',
          content_mm:     data.content_mm || '',
          event_start:    data.event_start ? mmtInputFromStored(data.event_start) : '',
          event_end:      data.event_end   ? mmtInputFromStored(data.event_end)   : '',
          event_location: data.event_location || '',
          cover_url:      data.cover_url || '',
          status:         data.status || 'published',
          is_pinned:      data.is_pinned || false,
          category_id:    data.category_id || '',
        })
      })
    } else {
      // Create: admin/mod only — mirror NewsEditPage: a non-admin/mod
      // is redirected away instead of seeing the full form and failing
      // at RLS on Save.
      const allowed = isAdmin || isModerator
      setCanEdit(allowed)
      if (!allowed) { showError('Event ထည့်ရန် Admin / Moderator သာ ခွင့်ရှိသည်'); navigate('/calendar'); return }
    }
  }, [id, user, isAdmin, isModerator, isLoggedIn, authLoading, navigate])

  async function set(key, value) { setForm(f => ({ ...f, [key]: value })) }

  async function handleCoverUpload(file) {
    setCoverUploading(true)
    try {
      const url = await uploadImage(file, 'events/covers')
      set('cover_url', url)
    } catch (err) {
      showError(err?.message || 'ပုံတင်ရာတွင် အမှားဖြစ်သွားသည်')
    } finally {
      setCoverUploading(false)
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    // S12 (v9.17): title in either language is enough, like news.
    if (!form.title?.trim() && !form.title_mm?.trim()) { showError('ခေါင်းစဉ် (မြန်မာ သို့မဟုတ် English) တစ်ခု ထည့်ပါ'); return }
    if (!form.event_start) return
    // S11 (v9.17): end must be after start.
    if (form.event_end && form.event_end < form.event_start) { showError('ပြီးဆုံးချိန်သည် စတင်ချိန်ထက် နောက်ကျရမည်'); return }
    setSaving(true)

    // datetime-local is Myanmar wall time — never new Date(v).toISOString()
    // (that shifts it 6.5h back to UTC).
    const payload = {
      ...form,
      type: 'event',
      title: form.title || form.title_mm,
      event_start: form.event_start ? localInputToMMT(form.event_start) : null,
      event_end:   form.event_end   ? localInputToMMT(form.event_end)   : null,
      // S13 (v9.17): preserve the original author on edit (NewsEditPage).
      author_id:   isEdit ? original?.author_id || user?.id : user?.id,
      updated_at:  new Date().toISOString(),
    }

    if (isEdit) {
      const { error } = await supabase.from('posts').update(payload).eq('id', id)
      if (error) { showError(error.message); setSaving(false); return }
      // Audit log is fire-and-forget — it must never delay the toast.
      log({ action: 'update', table: 'posts', id, name: form.title, before: original, after: payload })
        .then(ok => { if (!ok) console.warn('Audit log failed for event update') })
    } else {
      const { data, error } = await supabase.from('posts').insert({ ...payload, created_at: new Date().toISOString() }).select().single()
      if (error) { showError(error.message); setSaving(false); return }
      log({ action: 'create', table: 'posts', id: data?.id, name: form.title, after: payload })
        .then(ok => { if (!ok) console.warn('Audit log failed for event create') })
    }

    setSaved(true)
    setSaving(false)
    showSuccess('✓ သိမ်းပြီးပါပြီ')
    saveTimerRef.current = setTimeout(() => navigate('/calendar'), 1000)
  }

  async function handleDelete() {
    if (!(await confirmDialog(`"${form.title}" ကို ဖျက်မည်လား?`, { danger: true }))) return
    const { error } = await supabase.from('posts').delete().eq('id', id)
    if (error) { showError(error.message); return }
    log({ action: 'delete', table: 'posts', id, name: form.title, before: original })
      .then(ok => { if (!ok) console.warn('Audit log failed for event delete') })
    navigate('/calendar')
  }

  if (!canEdit) return null  // redirect handled in useEffect

  return (
    <div className="pb-10">
      {/* Sticky header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#140020] sticky top-[var(--header-h)] z-40 border-b border-white/8">
        <div className="flex items-center gap-3">
          <button onClick={goBack} className="w-9 h-9 rounded-xl bg-white/8 flex items-center justify-center" aria-label="Back">
            <ArrowLeft size={18} className="text-white" />
          </button>
          <div>
            <h1 className="font-display font-bold text-sm text-white">
              {isEdit ? 'Event ပြင်မည်' : 'Event ထည့်မည်'}
            </h1>
            <p className="text-[10px] text-white/60">Admin / Moderator only</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isEdit && (
            <button onClick={handleDelete} className="w-9 h-9 rounded-xl btn-danger flex items-center justify-center transition-colors">
              <Trash2 size={16} className="text-white" />
            </button>
          )}
          <button
            onClick={handleSave}
            // EF2 (v9.20): the disable condition must mirror handleSave —
            // a title in EITHER language is enough (S12). Requiring the
            // English title made a Myanmar-only event unsavable forever.
            disabled={saving || (!form.title?.trim() && !form.title_mm?.trim()) || !form.event_start}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-display font-semibold transition-all ${
              saved
                ? 'bg-green-500/20 border border-green-500/40 text-green-400'
                : 'btn-primary disabled:opacity-50'
            }`}
          >
            {saving ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              : saved ? '✓ Saved'
              : <><Save size={14} /> Save</>}
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="px-4 space-y-4 pt-4">
        {/* Cover */}
        <div>
          <label className="block text-xs text-white/50 mb-2">Cover ပုံ</label>
          {form.cover_url ? (
            <div className="relative h-40">
              <img src={form.cover_url} alt="" className="w-full h-full object-cover rounded-2xl" />
              <button type="button" onClick={() => set('cover_url', '')} className="absolute top-2 right-2 w-7 h-7 bg-black/60 rounded-lg flex items-center justify-center text-white text-xs hover:bg-red-500/70">✕</button>
            </div>
          ) : (
            <ImageUploader onUpload={handleCoverUpload} loading={coverUploading} label="Cover ပုံ တင်ရန်" />
          )}
        </div>

        {/* EF2: English title is NOT required on its own — either language suffices (S12) */}
        <Field label="ခေါင်းစဉ် (English)" error={(!form.title?.trim() && !form.title_mm?.trim()) ? 'ခေါင်းစဉ် (မြန်မာ သို့မဟုတ် English) တစ်ခု ထည့်ပါ' : ''}>
          <input type="text" value={form.title} onChange={e => set('title', e.target.value)} className={'input-dark' + ((!form.title?.trim() && !form.title_mm?.trim()) ? ' border-red-500/60' : '')} placeholder="e.g. Taunggyi Literature Festival" />
        </Field>

        <Field label="ခေါင်းစဉ် (မြန်မာ)">
          <input type="text" value={form.title_mm} onChange={e => set('title_mm', e.target.value)} className="input-dark font-myanmar" placeholder="ဥပမာ — တောင်ကြီး စာပေပွဲတော်" />
        </Field>

        {/* Date & Time */}
        <div className="border-t border-white/8 pt-4">
          <div className="flex items-center gap-2 mb-1">
            <CalendarDays size={14} className="text-brand-300" />
            <p className="text-xs text-white/60 font-display font-semibold uppercase tracking-wider">ရက်စွဲနှင့် အချိန်</p>
          </div>
          <p className="text-[10px] text-white/60 font-myanmar mb-3">ဥပမာ — 2026-11-10 09:00 (ရက်၊ လ၊ နှစ်၊ အချိန်)</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date & time" required error={!form.event_start ? 'စတင်ရက်/အချိန် ထည့်ပါ' : ''}>
              <input
                type="datetime-local"
                value={form.event_start}
                onChange={e => set('event_start', e.target.value)}
                className={'input-dark' + (!form.event_start ? ' border-red-500/60' : '')}
                required
              />
            </Field>
            <Field label="End date & time">
              <input
                type="datetime-local"
                value={form.event_end}
                onChange={e => set('event_end', e.target.value)}
                min={form.event_start}
                className="input-dark"
              />
            </Field>
          </div>
        </div>

        {/* Location */}
        <Field label="တည်နေရာ">
          <div className="relative">
            <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
            <input
              type="text"
              value={form.event_location}
              onChange={e => set('event_location', e.target.value)}
              className="input-dark pl-9 font-myanmar"
              placeholder="ဖြစ်ရပ် ကျင်းပမည့် နေရာ..."
            />
          </div>
        </Field>

        {/* Content */}
        <Field label="အကြောင်းအရာ (မြန်မာ)">
          <textarea
            value={form.content_mm}
            onChange={e => set('content_mm', e.target.value)}
            className="input-dark font-myanmar resize-none h-28"
            placeholder="Event အကြောင်း ဖော်ပြချက်..."
          />
        </Field>

        <Field label="Content (English)">
          <textarea
            value={form.content}
            onChange={e => set('content', e.target.value)}
            className="input-dark resize-none h-24"
            placeholder="Event description..."
          />
        </Field>

        {/* Settings */}
        <div className="border-t border-white/8 pt-4 space-y-3">
          <p className="text-xs text-white/60 font-display font-semibold uppercase tracking-wider">Settings</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category">
              <select value={form.category_id} onChange={e => set('category_id', e.target.value)} className="select-dark">
                <option value="">— ရွေးရန် —</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.icon} {c.name_mm || c.name}</option>
                ))}
              </select>
              {catError && (
                <p className="text-xs text-red-400 mt-1 font-myanmar">Category တင်မရပါ — <button type="button" onClick={loadCategories} className="underline text-brand-300">ပြန်ကြိုးစားမည်</button></p>
              )}
            </Field>
            <Field label="Status">
              <select value={form.status} onChange={e => set('status', e.target.value)} className="select-dark">
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </Field>
            <Field label="Pinned">
              <select value={form.is_pinned ? 'yes' : 'no'} onChange={e => set('is_pinned', e.target.value === 'yes')} className="select-dark">
                <option value="no">No</option>
                <option value="yes">📌 Yes</option>
              </select>
            </Field>
          </div>
        </div>

        {/* Permission note */}
        <div className="bg-amber-500/8 border border-amber-500/15 rounded-xl px-3 py-2.5">
          <p className="text-[10px] text-amber-400/70 font-myanmar">
            ⚠️ Event ထည့်ခြင်း/ပြင်ဆင်ခြင်းကို Admin နှင့် Moderator တို့သာ ပြုလုပ်နိုင်သည်
          </p>
        </div>
      </form>
    </div>
  )
}
