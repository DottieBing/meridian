import { sql } from 'drizzle-orm'
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { businesses } from './businesses'
import { createdAt, pk, updatedAt } from './columns'
import { workspaces } from './workspaces'

export type PitchKind = 'email' | 'message'
export type PitchStyle = 'friendly' | 'observational' | 'direct' | 'consultative'
export type PitchStatus = 'draft' | 'sent'

/**
 * A message to a lead. Meridian writes it, a person sends it. The problems it mentions are stored with it, so replies
 * can teach us which problems are worth mentioning.
 */
export const pitches = pgTable(
  'pitches',
  {
    id: pk(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    status: text('status').$type<PitchStatus>().notNull().default('draft'),
    kind: text('kind').$type<PitchKind>().notNull(),
    style: text('style').$type<PitchStyle>().notNull(),
    /** Goes up each time another version is asked for. */
    variant: integer('variant').notNull().default(0),
    subject: text('subject').notNull().default(''),
    body: text('body').notNull(),
    problems: jsonb('problems').$type<string[]>().notNull(),
    edited: boolean('edited').notNull().default(false),
    sentVia: text('sent_via'),
    sentTo: text('sent_to'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('pitches_one_draft_uq').on(t.businessId).where(sql`${t.status} = 'draft'`),
    index('pitches_ws_status_idx').on(t.workspaceId, t.status, t.updatedAt),
  ],
)

export const pitchSettings = pgTable('pitch_settings', {
  workspaceId: uuid('workspace_id')
    .primaryKey()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  /** How messages are signed. Empty until the operator fills it in. */
  signature: text('signature').notNull().default(''),
  updatedAt: updatedAt(),
})
