import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { BootScreen } from './components/brand/BootScreen'
import { AppShell } from './components/layout/AppShell'
import { PageHeader } from './components/ui/PageHeader'
import { PLANNED_ITEMS } from './config/nav'
import { BusinessDetailPage } from './pages/BusinessDetailPage'
import { Dashboard } from './pages/Dashboard'
import { DiscoverPage } from './pages/DiscoverPage'
import { DiscoveryHistoryPage } from './pages/DiscoveryHistoryPage'
import { Leads } from './pages/Leads'
import { PlannedPage } from './pages/PlannedPage'
import { WhatWorksPage } from './pages/WhatWorksPage'
import { OutreachPage } from './pages/OutreachPage'
import { ReportSettingsPage } from './pages/ReportSettingsPage'
import { InternalReportPage } from './pages/InternalReportPage'

export default function App() {
  const [booted, setBooted] = useState(() => sessionStorage.getItem('meridian-booted') === '1')

  return (
    <>
      {!booted && (
        <BootScreen
          onFinish={() => {
            sessionStorage.setItem('meridian-booted', '1')
            setBooted(true)
          }}
        />
      )}
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="outreach" element={<OutreachPage />} />
          <Route path="what-works" element={<WhatWorksPage />} />
          <Route path="owners" element={<Navigate to="/leads?owner=1" replace />} />
          <Route path="discover" element={<DiscoverPage />} />
          <Route path="discovery-history" element={<DiscoveryHistoryPage />} />
          <Route path="leads" element={<Leads />} />
          <Route path="leads/:id" element={<BusinessDetailPage />} />
          <Route path="leads/:id/report" element={<InternalReportPage />} />
          <Route path="settings/report" element={<ReportSettingsPage />} />
          {PLANNED_ITEMS.map((item) => (
            <Route key={item.path} path={item.path} element={<PlannedPage item={item} />} />
          ))}
          <Route
            path="*"
            element={
              <div className="mx-auto max-w-4xl p-6 lg:p-8">
                <PageHeader title="Page not found" description="That address doesn't exist in Meridian." />
              </div>
            }
          />
        </Route>
      </Routes>
    </>
  )
}