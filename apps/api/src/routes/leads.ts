import { businesses, desc, eq, leadEvents, type Db } from '@meridian/db'
import { leadUpdateRequest, uuidParam } from '@meridian/shared'
import type { FastifyPluginAsync } from 'fastify'

/** What happened with a lead: its stage, and notes. */
export const leadRoutes =
  (db: Db): FastifyPluginAsync =>
  async (app) => {
    app.get('/api/v1/businesses/:id/activity', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      if (!p.success) return reply.code(400).send({ error: 'Invalid id' })
      const rows = await db
        .select({
          id: leadEvents.id, fromStatus: leadEvents.fromStatus, toStatus: leadEvents.toStatus,
          note: leadEvents.note, createdAt: leadEvents.createdAt,
        })
        .from(leadEvents)
        .where(eq(leadEvents.businessId, p.data.id))
        .orderBy(desc(leadEvents.createdAt))
        .limit(200)
      return { data: rows }
    })

    app.post('/api/v1/businesses/:id/activity', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      if (!p.success) return reply.code(400).send({ error: 'Invalid id' })
      const body = leadUpdateRequest.safeParse(req.body ?? {})
      if (!body.success) return reply.code(400).send({ error: 'Invalid payload', issues: body.error.issues })
      const { status, note } = body.data

      return db.transaction(async (tx) => {
        const [lead] = await tx
          .select({ workspaceId: businesses.workspaceId, status: businesses.status })
          .from(businesses)
          .where(eq(businesses.id, p.data.id))
          .for('update')
        if (!lead) return reply.code(404).send({ error: 'Business not found' })

        const changed = status !== undefined && status !== lead.status
        if (changed) {
          await tx.update(businesses).set({ status, updatedAt: new Date() }).where(eq(businesses.id, p.data.id))
        }
        if (changed || note) {
          await tx.insert(leadEvents).values({
            workspaceId: lead.workspaceId, businessId: p.data.id,
            fromStatus: changed ? lead.status : null, toStatus: changed ? status : null, note: note ?? null,
          })
        }
        return { data: { status: changed ? status : lead.status } }
      })
    })
  }
