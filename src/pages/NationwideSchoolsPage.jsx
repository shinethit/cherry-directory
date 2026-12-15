import { useSEO } from '../hooks/useSEO'
import NationwideSchoolsSection from '../components/NationwideSchoolsSection'

// v9.48: the schools list now lives UNDER the Education category in
// DirectoryPage (user order 2026-12-15); the sidebar/drawer/community
// entries are gone. This route stays only so existing shared links
// keep working — it renders the same section with URL-synced filters.
// The dataset chunk stays lazy through this page's dynamic import in
// App.jsx, exactly as in v9.47.
export default function NationwideSchoolsPage() {
  useSEO({ title: 'နိုင်ငံတစ်ဝန်း ကျောင်းစာရင်း' })
  return <NationwideSchoolsSection syncUrl />
}
