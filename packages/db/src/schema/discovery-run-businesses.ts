import { boolean, index, pgTable, primaryKey, uuid } from 'drizzle-orm/pg-core'
import { businesses } from './businesses'
import { createdAt } from './columns'
import { discoveryRuns } from './discovery-runs'

/** Which businesses each search returned, including ones already known from an earlier search. */
export const discoveryRunBusinesses = pgTable(
  'discovery_run_businesses',
  {
    runId: uuid('run_id')
      .notNull()
      .references(() => discoveryRuns.id, { onDelete: 'cascade' }),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    /** True when this search is the one that first added the business. */
    isNew: boolean('is_new').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.runId, t.businessId] }),
    index('discovery_run_businesses_business_idx').on(t.businessId),
  ],
)
