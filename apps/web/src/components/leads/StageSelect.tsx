import { isStage, STAGES, stageOf } from '../../lib/stages'
import { useUpdateLead } from '../../lib/queries'

export function StageSelect({ businessId, status }: { businessId: string; status: string }) {
  const update = useUpdateLead(businessId)
  return (
    <div>
      <select
        value={stageOf(status).id}
        disabled={update.isPending}
        onChange={(e) => {
          if (isStage(e.target.value)) update.mutate({ status: e.target.value })
        }}
        aria-label="Where this lead stands"
        className="rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-line/60 disabled:opacity-50"
      >
        {STAGES.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
      {update.isError && <p className="mt-1 text-xs text-danger">That didn’t save. Is the API running?</p>}
    </div>
  )
}
