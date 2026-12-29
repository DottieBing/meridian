import {
  createOwnerSearch, leadsNeedingOwner, monthlyLimit, runOwnerSearch, searchProvider, searchesThisMonth,
} from '@meridian/contacts'
import { eq, investigations, type Db } from '@meridian/db'
import type { Boss } from '@meridian/queue'
import { QUEUES, ownerSearchPayload } from '@meridian/shared'
import type { Logger } from '../logger'

export async function registerOwners(boss: Boss, db: Db, log: Logger): Promise<void> {
  await boss.work(QUEUES.ownerSearch, { includeMetadata: true }, async (jobs) => {
    for (const job of jobs) {
      const { investigationId } = ownerSearchPayload.parse(job.data)
      try {
        await runOwnerSearch(db, investigationId, (m) => log.info(m))
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        const last = job.retryCount >= job.retryLimit
        log.error(`owner search ${investigationId}: ${message}${last ? '' : ' (will try again)'}`)
        await db
          .update(investigations)
          .set({ status: last ? 'failed' : 'queued', error: message.slice(0, 2000), finishedAt: last ? new Date() : null })
          .where(eq(investigations.id, investigationId))
        if (!last) throw e
      }
    }
  })
}

/** After a website was read without naming its owner, look elsewhere. Quietly does nothing when search is not set up. */
export async function searchOwnerIfUnknown(boss: Boss, db: Db, businessId: string): Promise<void> {
  if (!searchProvider() || (await searchesThisMonth(db)) >= monthlyLimit()) return
  if ((await leadsNeedingOwner(db, { limit: 1, businessId })).length === 0) return
  const s = await createOwnerSearch(db, businessId)
  if (s && s !== 'missing') await boss.send(QUEUES.ownerSearch, { investigationId: s.id })
}
