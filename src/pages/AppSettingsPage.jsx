import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Save, Plus, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { withTimeout } from '../lib/withTimeout'
import { useAuth } from '../contexts/AuthContext'
import { useSEO } from '../hooks/useSEO'
import { useAuditLog } from '../hooks/useAuditLog'
import { showError, showSuccess } from '../lib/toast'
import { invalidateAppConfig } from '../contexts/AppConfigContext'
import InfoTip from '../components/InfoTip'

export default function AppSettingsPage() {
  const navigate = useNavigate()
  const { isAdmin, loading: authLoading } = useAuth()
  const { log } = useAuditLog()
  useSEO({ title: 'App Settings' })

  const [cities, setCities]   = useState([])
  const [cityError, setCityError] = useState('')
  const [newCity, setNewCity] = useState('')
  const [appName, setAppName] = useState('')
  const [appCity, setAppCity] = useState('')
  const [saving, setSaving]   = useState(false)
  // S13 (v9.17): inputs stay disabled until the first load completes,
  // so an admin cannot edit (and save over) empty defaults while the
  // real values are still in flight.
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState(false)
  // Which sections were just saved — cleared as soon as anything is
  // edited again (G20).
  const [justSaved, setJustSaved] = useState(false)

  useEffect(() => { setJustSaved(false) }, [appName, appCity, cities])

  // AS5 (v9.20): withTimeout + retry — the bare .then() used to leave the
  // inputs disabled forever on a hung query, and a null data return never
  // set loaded at all.
  async function loadSettings() {
    setLoadError(false)
    try {
      const { data, error } = await withTimeout(supabase.from('app_config').select('*'), 30000, 'App settings')
      if (error) throw error
      if (!data) { setLoaded(true); return }
      data.forEach(({ key, value }) => {
        try {
          const v = JSON.parse(value)
          if (key === 'cities')   setCities(Array.isArray(v) ? v : [])
          if (key === 'app_name') setAppName(v)
          if (key === 'app_city') setAppCity(v)
        } catch {
          // Was a silent skip — an unparseable row now says so instead
          // of leaving a setting mysteriously empty.
          console.warn('Unparseable app_config row, skipped:', key)
          showError(`Settings '${key}' ဖတ်မရပါ — တန်ဖိုး မမှန်ကန်ပါ`)
        }
      })
      setLoaded(true)
    } catch (e) {
      // A failed load still unblocks editing (values stay as-is) and
      // offers a retry — the old code showed the raw error.message.
      console.warn('App settings load error:', e)
      showError('Settings ရယူရာတွင် အမှားရှိသည်')
      setLoadError(true)
      setLoaded(true)
    }
  }

  useEffect(() => {
    if (!isAdmin) return
    loadSettings()
  }, [isAdmin])

  async function save() {
    if (!appName.trim()) {
      showError('App Name အလွတ် သိမ်းလို့မရပါ — နာမည် ထည့်ပါ')
      return
    }
    setSaving(true)
    try {
    // Sequential upserts with per-key error reporting: the old
    // Promise.all() could half-save (two keys changed, one failed)
    // behind a single generic "Error" toast.
    const keys = [
      { key: 'app_name', value: JSON.stringify(appName), label: 'App Name' },
      { key: 'app_city', value: JSON.stringify(appCity), label: 'City Name (Myanmar)' },
      { key: 'cities',   value: JSON.stringify(cities),  label: 'Cities List' },
    ]
    const failedKeys = []
    for (const entry of keys) {
      // supabase upsert() returns { error } — it never throws, so
      // each result must be checked or a failed save looks saved.
      const { error } = await supabase.from('app_config').upsert(entry)
      // Fixed label only — the raw error.message used to reach the user
      // in the failed-keys toast.
      if (error) { console.error('Save app setting error:', entry.key, error); failedKeys.push(entry.label) }
    }
    if (failedKeys.length > 0) {
      showError('✗ သိမ်းမရသော Settings: ' + failedKeys.join('; '))
      setSaving(false)
      return
    }
    // invalidateAppConfig() now actually re-fetches in the provider,
    // so the app shows the new values without a reload.
    invalidateAppConfig()
    // Audit log (fire-and-forget) — save previously had no audit entry.
    log({ action: 'update', table: 'app_config', name: 'App Settings', after: { app_name: appName, app_city: appCity, cities } })
      .then(ok => { if (!ok) console.warn('Audit log failed for app settings save') })
    showSuccess('✓ သိမ်းပြီး')
    setJustSaved(true)
    } catch (err) {
      // v9.48: a thrown upsert used to leave Save spinning disabled.
      console.error('Save app settings failed:', err)
      showError('✗ သိမ်းမရပါ — ပြန်ကြိုးစားမည်')
    } finally {
      setSaving(false)
    }
  }

  function addCity() {
    const c = newCity.trim()
    if (!c) { setCityError('မြို့အမည် ထည့်ပါ'); return }
    if (cities.includes(c)) { setCityError('ဤမြို့ ရှိနေပြီးဖြစ်သည်'); return }
    setCityError('')
    setCities(prev => [...prev, c])
    setNewCity('')
  }

  function removeCity(c) {
    setCities(prev => prev.filter(x => x !== c))
  }

  // While auth is loading the role is unknown — wait instead of
  // flashing the lock screen to a signed-in admin.
  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60dvh]">
        <p className="text-white/60 font-myanmar">စစ်ဆေးနေသည်...</p>
      </div>
    )
  }

  if (!isAdmin) return (
    <div className="flex flex-col items-center justify-center min-h-[60dvh] px-8 text-center gap-3">
      <p className="text-white/60 font-myanmar">Admin သာ ဝင်ခွင့်ရှိသည်</p>
      <button onClick={() => navigate('/')} className="btn-primary text-xs px-4 py-2">Home ပြန်မည်</button>
    </div>
  )

  return (
    <div className="pb-10">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3">
        <button onClick={() => navigate(-1)} className="w-9 h-9 rounded-xl bg-white/8 flex items-center justify-center flex-shrink-0">
          <ArrowLeft size={18} className="text-white" />
        </button>
        <h1 className="font-display font-bold text-lg text-white">⚙️ App Settings</h1>
      </div>

      <div className="px-4 space-y-5">

        {loadError && (
          <div className="card-dark rounded-2xl p-4 text-center space-y-2 border border-red-500/30">
            <p className="text-sm text-red-400 font-myanmar">Settings ရယူမရပါ — တန်ဖိုးများ မပြည့်စုံသေးပါ</p>
            <button onClick={loadSettings} className="btn-primary text-xs px-4 py-2">ပြန်ကြိုးစားမည်</button>
          </div>
        )}

        {/* App identity */}
        <div className="card-dark rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-display font-bold text-white/50 uppercase tracking-wider">App Identity</p>
            {justSaved && <span className="text-[10px] font-bold text-green-400 font-myanmar">✓ သိမ်းပြီးပါပြီ</span>}
          </div>
          <div>
            <label className="flex items-center gap-1 text-xs text-white/50 mb-1.5">App Name<InfoTip text="App ၏ အမည် — Header နှင့် browser tab တွင် ပြသမည်" /></label>
            <input value={appName} onChange={e => setAppName(e.target.value)} disabled={!loaded} className="input-dark disabled:opacity-50" placeholder="Cherry Directory" />
          </div>
          <div>
            <label className="flex items-center gap-1 text-xs text-white/50 mb-1.5">မြို့အမည်<InfoTip text="Header အောက်တွင် ပြမည့် မြို့အမည် — App က ဘယ်မြို့အတွက်လဲဆိုတာ ပြသည်" /></label>
            <input value={appCity} onChange={e => setAppCity(e.target.value)} disabled={!loaded} className="input-dark font-myanmar disabled:opacity-50" placeholder="တောင်ကြီးမြို့" />
          </div>
        </div>

        {/* Cities */}
        <div className="card-dark rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-display font-bold text-white/50 uppercase tracking-wider">မြို့/ဒေသ List</p>
            {justSaved && <span className="text-[10px] font-bold text-green-400 font-myanmar">✓ သိမ်းပြီးပါပြီ</span>}
          </div>
          <div className="flex justify-end"><InfoTip text="Directory filter နှင့် listing form တွင် ပေါ်မည် — မြို့အသစ် ထည့်လျှင် filter တွင် ရွေးနိုင်မည်" /></div>

          {/* Add city */}
          <div className="flex gap-2">
            <input
              value={newCity}
              onChange={e => { setNewCity(e.target.value); setCityError('') }}
              onKeyDown={e => e.key === 'Enter' && addCity()}
              placeholder="မြို့အမည် ထည့်ပါ..."
              disabled={!loaded}
              className={'input-dark flex-1 disabled:opacity-50' + (cityError ? ' border-red-500/60' : '')}
              maxLength={30}
            />
            {cityError && <p className="text-xs text-red-400 mt-1 font-myanmar">{cityError}</p>}
            <button onClick={addCity} disabled={!loaded || !newCity.trim()} className="btn-primary px-4 disabled:opacity-40">
              <Plus size={16} />
            </button>
          </div>

          {/* City list */}
          <div className="space-y-2">
            {cities.map((c, i) => (
              <div key={c} className="flex items-center gap-2 px-3 py-2 bg-white/5 border border-white/8 rounded-xl">
                <span className="text-[10px] text-white/60 w-5 flex-shrink-0">{i + 1}.</span>
                <p className="flex-1 text-sm text-white">{c}</p>
                <button onClick={() => removeCity(c)} disabled={!loaded} className="w-7 h-7 rounded-lg btn-danger flex items-center justify-center flex-shrink-0 disabled:opacity-40">
                  <X size={12} />
                </button>
              </div>
            ))}
            {cities.length === 0 && (
              <p className="text-center text-white/60 text-xs py-4">မြို့ မရှိသေး</p>
            )}
          </div>
        </div>

        {/* Save */}
        <button onClick={save} disabled={!loaded || saving} className="w-full btn-primary flex items-center justify-center gap-2 py-3">
          <Save size={16} />
          {saving ? 'သိမ်းနေသည်...' : 'Settings သိမ်းမည်'}
        </button>
      </div>
    </div>
  )
}