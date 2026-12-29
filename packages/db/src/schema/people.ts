import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { businesses } from './businesses'
import { createdAt, pk } from './columns'
import { evidence } from './evidence'
import { workspaces } from './workspaces'

/** owner: founder or owner. boss: runs it (CEO, managing director). manager: may decide about the website. */
export type PersonKind = 'owner' | 'boss' | 'manager'
export type PersonReview = 'unreviewed' | 'confirmed' | 'rejected'

/** People a business names in public as its owner or leader. Every row has the page it came from. */
export const businessPeople = pgTable(
  'business_people',
  {
    id: pk(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    normalizedName: text('normalized_name').notNull(),
    role: text('role').notNull(),
    kind: text('kind').$type<PersonKind>().notNull(),
    confidence: integer('confidence').notNull(),
    /** What the operator said about it. A rejected name stays, so the next scan does not bring it back. */
    review: text('review').$type<PersonReview>().notNull().default('unreviewed'),
    evidenceId: uuid('evidence_id')
      .notNull()
      .references(() => evidence.id, { onDelete: 'restrict' }),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    staleAt: timestamp('stale_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('business_people_uq').on(t.businessId, t.normalizedName),
    index('business_people_ws_idx').on(t.workspaceId, t.kind),
  ],
)
