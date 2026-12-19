// v9.50: Education school groups — LIGHT metadata only.
// This module must never import the school/college datasets: the
// Directory picker is in the main bundle, the datasets stay in lazy
// chunks. Counts here are pinned against the real datasets by
// education950.test.jsx, so a label cannot drift silently.
// Level spellings are the dataset's exact printed levels (user order
// 2026-12-19: each level in its own place under Education).
export const SCHOOL_GROUPS = [
  { id: 'high-primary', kind: 'level', level: 'အထက်တန်း (မူဆင့်ပါ)', mm: 'အထက်တန်း (မူဆင့်ပါ)', en: 'High school (with primary)', count: 584, icon: '🎓' },
  { id: 'high', kind: 'level', level: 'အထက်တန်း (မူဆင့်မပါ)', mm: 'အထက်တန်း (မူဆင့်မပါ)', en: 'High school (no primary)', count: 204, icon: '🏫' },
  { id: 'high-level', kind: 'level', level: 'ထက်ဆင့်သင်', mm: 'ထက်ဆင့်သင်', en: 'Upper-level teaching', count: 234, icon: '📚' },
  { id: 'middle', kind: 'level', level: 'အလယ်တန်း', mm: 'အလယ်တန်း', en: 'Middle school', count: 353, icon: '🏫' },
  { id: 'middle-level', kind: 'level', level: 'လယ်ဆင့်သင်', mm: 'လယ်ဆင့်သင်', en: 'Middle-level teaching', count: 12, icon: '📖' },
  { id: 'primary', kind: 'level', level: 'မူလတန်း', mm: 'မူလတန်း', en: 'Primary school', count: 360, icon: '🎒' },
  { id: 'international', kind: 'international', mm: 'နိုင်ငံတကာသင်ရိုး ကျောင်းများ', en: 'International School', count: 269, icon: '🌍' },
  { id: 'colleges', kind: 'colleges', mm: 'ပုဂ္ဂလိက ကောလိပ်များ', en: 'Private colleges', count: 72, icon: '🏛️' },
]

export const CLOSED_GROUP = {
  id: 'closed', kind: 'closed', mm: 'ပိတ်သိမ်းကျောင်းများ', en: 'Closed schools', count: 4, icon: '🔒',
}

// v9.51: the audited real listings that are in NEITHER ministry
// list (lib/educationMerge.js OTHER_SCHOOLS, pinned to this count by
// education951.test.jsx). Their level is not guessed and they are
// never counted into the ministry counts above. Sits after the
// colleges and before closed: open schools first, closed last.
export const OTHER_GROUP = {
  id: 'other', kind: 'other', mm: 'အခြားကျောင်းများ', en: 'Other schools', count: 5, icon: '🏫',
}

export function groupById(id, extra = []) {
  return [...SCHOOL_GROUPS, OTHER_GROUP, ...extra, CLOSED_GROUP].find((g) => g.id === id) || null
}

// URL: ?schools=<group id>. The old v9.48 ?schools=1 (and anything
// unknown) maps to null = the Education picker itself, where every
// level row now sits — old shared links land somewhere sensible,
// never a dead end.
export function groupIdFromParam(value, extra = []) {
  const g = groupById(value, extra)
  return g ? g.id : null
}

// Locked filter base for a group list: the list can never escape its
// level/curriculum/closed set, whatever search/filter/clear does.
export function baseFiltersForGroup(group) {
  if (!group) return null
  if (group.kind === 'level') {
    return { curriculum: 'national', tab: 'approved', q: '', region: '', township: '', level: group.level }
  }
  if (group.kind === 'international') {
    return { curriculum: 'international', tab: 'approved', q: '', region: '', township: '', level: '' }
  }
  if (group.kind === 'closed') {
    return { curriculum: 'national', tab: 'closed', q: '', region: '', township: '', level: '' }
  }
  return null
}
