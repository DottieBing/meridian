import { boolean, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { businesses } from './businesses'

export const businessReports = pgTable('business_reports', {
  businessId: uuid('business_id')
    .primaryKey()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  /** Overrides the default inclusion rule per finding code. Absent code = default rule applies. */
  findingOverrides: jsonb('finding_overrides').$type<Record<string, boolean>>().notNull().default({}),
  includeMobile: boolean('include_mobile').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})