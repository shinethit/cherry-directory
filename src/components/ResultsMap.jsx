import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLang } from '../contexts/LangContext'

// v9.46: right-rail map of the current Directory results. Points
// come from rows the page already fetched (listings select '*'
// carries latitude/longitude) — no extra query. Mounted only
// inside a railOnly slot, so it never loads Leaflet on phone.
// Leaflet loads from CDN exactly like MapEmbed/LocationPicker.
const TAUNGGYI = { lat: 20.97, lng: 97.04 } // LocationPicker default

export function validPoints(points) {
  return (points || []).filter((p) => {
    const lat = parseFloat(p?.latitude)
    const lng = parseFloat(p?.longitude)
    return Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0
  })
}

export default function ResultsMap({ points, title }) {
  const { lang } = useLang()
  const navigate = useNavigate()
  const mapRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const layerRef = useRef(null)
  const [leafletReady, setLeafletReady] = useState(
    typeof window !== 'undefined' && !!window.L,
  )
  const [loadError, setLoadError] = useState(false)
  const rows = validPoints(points)

  useEffect(() => {
    if (window.L) { setLeafletReady(true); return undefined }
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link')
      link.id = 'leaflet-css'
      link.rel = 'stylesheet'
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
      document.head.appendChild(link)
    }
    const existing = document.querySelector('script[src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"]')
    if (existing) {
      const onLoad = () => setLeafletReady(true)
      const onError = () => setLoadError(true)
      existing.addEventListener('load', onLoad)
      existing.addEventListener('error', onError)
      return () => {
        existing.removeEventListener('load', onLoad)
        existing.removeEventListener('error', onError)
      }
    }
    const script = document.createElement('script')
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
    script.onload = () => setLeafletReady(true)
    script.onerror = () => setLoadError(true)
    document.head.appendChild(script)
    return undefined
  }, [])

  // Create once; markers live in their own layer group so a filter
  // change swaps pins without recreating the map.
  useEffect(() => {
    if (!leafletReady || !mapRef.current || mapInstanceRef.current) return
    const L = window.L
    if (!L) return
    const map = L.map(mapRef.current, {
      center: [TAUNGGYI.lat, TAUNGGYI.lng],
      zoom: 13,
      zoomControl: true,
      attributionControl: true, // OSM attribution must stay visible
    })
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map)
    layerRef.current = L.layerGroup().addTo(map)
    mapInstanceRef.current = map
  }, [leafletReady])

  // Pins + framing follow the current result rows.
  useEffect(() => {
    const L = window.L
    const map = mapInstanceRef.current
    const layer = layerRef.current
    if (!L || !map || !layer) return
    layer.clearLayers()
    const latLngs = []
    rows.forEach((row) => {
      const lat = parseFloat(row.latitude)
      const lng = parseFloat(row.longitude)
      latLngs.push([lat, lng])
      const icon = L.divIcon({
        html: '<div style="font-size:22px;line-height:1;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.5));">🍒</div>',
        className: '',
        iconSize: [26, 26],
        iconAnchor: [13, 26],
      })
      const marker = L.marker([lat, lng], { icon }).addTo(layer)
      const label = document.createElement('b')
      label.style.fontFamily = 'sans-serif'
      label.textContent = (lang === 'mm' ? (row.name_mm || row.name) : (row.name || row.name_mm)) || ''
      marker.bindPopup(label)
      if (row.id) marker.on('click', () => navigate(`/directory/${row.id}`))
    })
    if (latLngs.length === 1) map.setView(latLngs[0], Math.max(map.getZoom(), 14))
    else if (latLngs.length > 1) map.fitBounds(latLngs, { padding: [24, 24], maxZoom: 15 })
    else map.setView([TAUNGGYI.lat, TAUNGGYI.lng], 13)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leafletReady, points, lang])

  // Rail width changes (breakpoint/container resize) must retile.
  useEffect(() => {
    const el = mapRef.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(() => {
      if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [leafletReady])

  useEffect(() => () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove()
      mapInstanceRef.current = null
      layerRef.current = null
    }
  }, [])

  return (
    <div className="card-dark rounded-2xl p-4">
      <h2 className="font-display font-bold text-base text-white mb-2">
        🗺️ {title || (lang === 'mm' ? 'ရလဒ်များ မြေပုံ' : 'Results map')}
      </h2>
      {loadError ? (
        <div className="w-full h-52 rounded-2xl overflow-hidden border border-red-500/30 bg-red-500/5 flex items-center justify-center p-4 text-center">
          <p className="text-xs text-red-400 font-myanmar">
            {lang === 'mm' ? 'မြေပုံ တင်မရပါ' : 'Map could not load'}
          </p>
        </div>
      ) : (
        <div
          ref={mapRef}
          data-testid="results-map"
          className="relative isolate w-full h-60 rounded-2xl overflow-hidden border border-white/10"
          style={{ zIndex: 0 }}
        />
      )}
      <p className="text-[11px] text-white/50 font-myanmar mt-2">
        {rows.length > 0
          ? (lang === 'mm' ? `တည်နေရာ ရှိသော လုပ်ငန်း ${rows.length} ခု` : `${rows.length} businesses with a location`)
          : (lang === 'mm' ? 'တောင်ကြီးမြို့' : 'Taunggyi')}
      </p>
    </div>
  )
}
