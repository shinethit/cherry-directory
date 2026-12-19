// v9.50: private colleges search/filter (same logic as SSSPS).
// Township read from printed address; no region derived.
import { myanmarVariants } from './myanmarSearch.js'

export function collegeTownship(college) {
  const matches = college.address.match(/[^\s၊,]+မြို့နယ်/g)
  return matches?.[matches.length - 1] ?? ''
}
export function collegeTownships(colleges) {
  const counts = new Map()
  for (const c of colleges) {
    const t = collegeTownship(c)
    if (t) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  return [...counts.entries()].map(([township, count]) => ({ township, count }))
}
export function filterPrivateColleges(colleges, query, township) {
  const words = String(query || '').trim().split(/\s+/).filter(Boolean)
  return colleges.filter((c) => {
    if (township && collegeTownship(c) !== township) return false
    const hay = [c.name, c.address, collegeTownship(c), c.serial, c.period]
      .map((h) => String(h || '').toLowerCase())
    return words.every((w) => myanmarVariants(w).some((v) => hay.some((h) => h.includes(v.toLowerCase()))))
  })
}
