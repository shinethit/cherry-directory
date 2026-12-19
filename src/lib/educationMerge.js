// v9.51: Education merge — the real directory listings under
// Education, merged INTO the ministry school groups (user complaint
// 2026-12-19: v9.50 left ကိုယ်ပိုင် အထက်တန်းကျောင်း (4) and
// အမျိုးအစားခွဲ မရှိ (7) standing beside the level rows, with the
// same schools in two places).
//
// LIGHT metadata only (12 audited listings): this module must never
// import the school datasets, so DirectoryPage can use the picker
// guard in the main bundle and the datasets stay in lazy chunks.
//
// Audit (live, read-only, 2026-12-19): Education held exactly 12
// approved listings — 7 filed directly, 4 under Private High School,
// 1 under Driving School. Every one was checked by name + township +
// address against both ministry datasets:
//   6 are the SAME school as a dataset row (DUPLICATE_LINKS below) —
//     shown once, as the dataset card inside its level list, with a
//     button through to the real listing page (phone etc. live
//     there). Never a second card.
//   5 are not in either ministry list (OTHER_SCHOOLS) — one honest
//     အခြားကျောင်းများ row. Their level is NOT guessed (Shwe Pyi
//     Hein / Wisdom Light in Taunggyi are not the same-named schools
//     in Dagon North / Lewe; MBIS is not in the ministry
//     international list; the Kalaw school is a government school),
//     and they are never counted into the ministry counts.
//   1 is the driving school — distinct, stays its own row.
// Shining Stars-မသွယ်(၂) (national #1444) is a separate campus and
// is deliberately NOT linked to the မသွယ် listing (#1486 only).
//
// Staleness limit, stated plainly: OTHER_SCHOOLS names/addresses are
// the audited 2026-12-19 snapshot; tapping a card opens the live
// listing page, which is always current. If a listing is renamed,
// the card label can lag until the next audit — the link still lands
// on the right listing.

export const AUDITED_DIRECT_COUNT = 7
export const AUDITED_PRIVATE_HIGH_COUNT = 4
export const DRIVING_LISTING_ID = '44da66c4-8bd7-4790-bba3-a57a6269d7a8'

// Dataset row -> real listing. Keyed by curriculum + serial because
// both datasets number their rows from 1.
export const DUPLICATE_LINKS = [
  { curriculum: 'national', serial: 1462, listingId: '6811450a-2e10-4bf9-aaef-d00e1b62447c' }, // Future Star Global, Hopong — အလယ်တန်း
  { curriculum: 'national', serial: 1457, listingId: 'da70e834-c9b5-47a6-b1e5-75ce1df0b582' }, // RCT, မ/၁၀၁ သီတာလမ်း — အလယ်တန်း
  { curriculum: 'national', serial: 1458, listingId: '83cf5f1f-6536-4605-b5ff-e5d9e7dc2bb9' }, // Royal Star, ၇၀/၈ မြကန်သာ — အလယ်တန်း
  { curriculum: 'international', serial: 255, listingId: '77aa4509-1c3e-42d2-807b-fbbf4e905c71' }, // Kings International, ဟော်စန္ဒာ
  { curriculum: 'national', serial: 1486, listingId: '3654d89a-6ee3-486d-aefc-5bc1b0827c1b' }, // Shining Stars-မသွယ် — အထက်တန်း (မူဆင့်ပါ)
  { curriculum: 'national', serial: 1438, listingId: '5d18bc22-faed-4e20-8c89-e6520d9bee2c' }, // KJG, ၉/၁၂၇-ခ ရေထွက်ဦး — အထက်တန်း (မူဆင့်ပါ)
]

// The dataset rows carry the printed curriculum label, not the id.
const CURRICULUM_ID_BY_LABEL = {
  'အစိုးရသင်ရိုး': 'national',
  'နိုင်ငံတကာသင်ရိုး': 'international',
}

export function listingIdForSchool(school) {
  // Approved rows only: a closed row can never borrow a listing.
  if (!school || (school.status && school.status !== 'ခွင့်ပြု')) return null
  const curriculum = CURRICULUM_ID_BY_LABEL[school.curriculum]
  const hit = DUPLICATE_LINKS.find(
    (d) => d.curriculum === curriculum && d.serial === school.serial,
  )
  return hit ? hit.listingId : null
}

// Real listing detail route (App.jsx: /directory/:id).
export function listingPath(id) {
  return `/directory/${id}`
}

// The 5 audited schools in neither ministry list. Name/city/address
// as audited live 2026-12-19; Aung Pwint has no known address, so
// none is invented.
export const OTHER_SCHOOLS = [
  {
    id: '74a06f52-5c20-403a-9227-dd162a733e19',
    name: 'Aung Pwint School',
    city: 'Hopong',
    address: '',
  },
  {
    id: '8fdc4bbe-2c04-4545-8d4c-27404b209e97',
    name: 'No. 2 Basic Education Post Primary School (Kalaw)',
    city: 'Kalaw',
    address: 'Min St, Kalaw',
  },
  {
    id: '5d924e8f-d761-4464-9bcb-c632a2807073',
    name: 'MBIS - Myanmar British International School',
    city: 'Taunggyi',
    address: '3-205, Golden Valley Ave, St 4, Kan Gyi Qtr, Taunggyi',
  },
  {
    id: '721de66f-2a18-436b-9f5b-e346ee541e01',
    name: 'Shwe Pyi Hein Private High School',
    city: 'Taunggyi',
    address: 'ဟမ/၃၊ West Circular Rd (near War Pyar junction), Kyaunggyi Su Qtr, Taunggyi',
  },
  {
    id: '5dc9ab15-a570-4848-89ad-94ecc8f56d88',
    name: 'Wisdom Light Private High School',
    city: 'Taunggyi',
    address: 'Taunggyi (plus-code Q2QM+2W3)',
  },
]

// Search inside အခြားကျောင်းများ: every word must match name, city
// or address (case-insensitive), same AND rule as the school lists.
export function filterOtherSchools(query) {
  const words = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return OTHER_SCHOOLS
  return OTHER_SCHOOLS.filter((s) => {
    const hay = `${s.name} ${s.city} ${s.address}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

// Categories are matched by name / name_mm, never only by id (same
// rule as Education itself in DirectoryPage).
export function isPrivateHighCategory(cat) {
  return !!cat && (cat.name === 'Private High School' || cat.name_mm === 'ကိုယ်ပိုင် အထက်တန်းကျောင်း')
}

// Future-proofing guard, per row and deterministic: an audited row
// is hidden ONLY while its live count is a known number no larger
// than the audited count. The moment a new listing is filed directly
// under Education (count > 7) or under Private High School
// (count > 4), that row comes back by itself — a new listing is
// never silently hidden. The price, stated plainly: until the next
// audit the returned row also shows the audited listings again.
// An unknown count (null, e.g. an offline cached picker) is never
// treated as audited, so the row stays visible. Any other
// sub-category (driving school, or one added later) always shows.
export function educationPickerRows({ directCount, subcategories } = {}) {
  const showDirect = !(typeof directCount === 'number' && directCount <= AUDITED_DIRECT_COUNT)
  const visibleSubcategories = (subcategories || []).filter((sub) => {
    if (!isPrivateHighCategory(sub)) return true
    return !(typeof sub.listing_count === 'number' && sub.listing_count <= AUDITED_PRIVATE_HIGH_COUNT)
  })
  return { showDirect, visibleSubcategories }
}
