import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { businesses } from './businesses'
import { createdAt, pk } from './columns'
import type { LeadStatus } from './enums'
import { workspaces } from './workspaces'

/**
 * What happened with a lead, never edited. This is what niche learning reads: the current status only says where
 * a lead ended up, not that it once replied.
 */
export const leadEvents = pgTable(
  'lead_events',
  {
    id: pk(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    /** Both null on an event that is only a note. */
    fromStatus: text('from_status').$type<LeadStatus>(),
    toStatus: text('to_status').$type<LeadStatus>(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [
    index('lead_events_business_idx').on(t.businessId, t.createdAt),
    index('lead_events_ws_status_idx').on(t.workspaceId, t.toStatus),
  ],
)
