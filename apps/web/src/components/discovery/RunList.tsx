import type { DiscoveryRunDto } from '@meridian/shared/api-types'
import { usePresets } from '../../lib/queries'
import { RunRow } from './RunRow'

export function RunList({ runs }: { runs: DiscoveryRunDto[] }) {
  const presets = usePresets()
  const labels = new Map((presets.data ?? []).map((p) => [p.id, p.label]))
  const workerBusy = runs.some((r) => r.status === 'running')
  return (
    <ul className="rounded-xl border border-border bg-surface">
      {runs.map((r) => (
        <RunRow key={r.id} run={r} label={r.preset === 'import' ? 'Added by you' : (labels.get(r.preset) ?? r.preset)} workerBusy={workerBusy} />
      ))}
    </ul>
  )
}
