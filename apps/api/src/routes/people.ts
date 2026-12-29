import {
  addPerson, asPersonName, createOwnerSearch, greeting, kindOf, leadsNeedingOwner, monthlyLimit, peopleOf,
  searchProvider, searchesThisMonth, ukRegister,
} from '@meridian/contacts'
import { businesses, businessPeople, eq, investigations, type Db } from '@meridian/db'
import { learn } from '@meridian/discovery'
import { friendlyName, pitchLessons } from '@meridian/pitch'
import type { Boss } from '@meridian/queue'
import { QUEUES, addPersonRequest, bulkOwnerSearchRequest, reviewPersonRequest, uuidParam } from '@meridian/shared'
import type { FastifyPluginAsync } from 'fastify'

export const peopleRoutes =
  (db: Db, boss: Boss): FastifyPluginAsync =>
  async (app) => {
    const status = async () => ({
      provider: searchProvider()?.id ?? null,
      ukRegister: ukRegister() !== null,
      used: await searchesThisMonth(db),
      limit: monthlyLimit(),
    })
    const enqueue = async (businessId: string) => {
      const s = await createOwnerSearch(db, businessId)
      if (!s || s === 'missing') return s
      const job = await boss.send(QUEUES.ownerSearch, { investigationId: s.id })
      if (job) return s
      await db
        .update(investigations)
        .set({ status: 'failed', error: 'The queue did not create a job', finishedAt: new Date() })
        .where(eq(investigations.id, s.id))
      throw new Error('The queue did not create a job')
    }

    app.get('/api/v1/owner-search', async () => ({ data: await status() }))

    app.post('/api/v1/businesses/:id/owner-search', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      if (!p.success) return reply.code(400).send({ error: 'Invalid id' })
      const st = await status()
      if (!st.provider && !st.ukRegister) return reply.code(409).send({ error: 'Owner search is not set up' })
      const s = await enqueue(p.data.id)
      if (s === 'missing') return reply.code(404).send({ error: 'Business not found' })
      return reply.code(202).send({ data: { started: s !== null } })
    })

    app.post('/api/v1/owner-searches', async (req, reply) => {
      const body = bulkOwnerSearchRequest.safeParse(req.body ?? {})
      if (!body.success) return reply.code(400).send({ error: 'Invalid payload', issues: body.error.issues })
      const st = await status()
      if (!st.provider) return reply.code(409).send({ error: 'Owner search is not set up' })
      const ids = st.used >= st.limit ? [] : await leadsNeedingOwner(db, body.data)
      let queued = 0
      for (const id of ids) if ((await enqueue(id)) !== null) queued++
      return reply.code(202).send({ data: { queued, limitReached: st.used >= st.limit } })
    })

    app.get('/api/v1/businesses/:id/people', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      if (!p.success) return reply.code(400).send({ error: 'Invalid id' })
      const [biz] = await db.select({ name: businesses.name }).from(businesses).where(eq(businesses.id, p.data.id)).limit(1)
      if (!biz) return reply.code(404).send({ error: 'Business not found' })
      const people = await peopleOf(db, p.data.id)
      const best = people.find((x) => x.sure) ?? null
      return { data: { people, greeting: greeting(best, friendlyName(biz.name)), greetingFor: best?.name ?? null } }
    })

    app.post('/api/v1/businesses/:id/people', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      if (!p.success) return reply.code(400).send({ error: 'Invalid id' })
      const body = addPersonRequest.safeParse(req.body ?? {})
      if (!body.success) return reply.code(400).send({ error: 'Invalid payload', issues: body.error.issues })
      const { name, role, sourceUrl } = body.data
      const id = await addPerson(db, {
        businessId: p.data.id, name: asPersonName(name, { allowSingle: true }) ?? name, role,
        kind: kindOf(role) ?? 'manager', sourceUrl: sourceUrl ?? null,
      })
      return id ? reply.code(201).send({ data: { id } }) : reply.code(404).send({ error: 'Business not found' })
    })

    app.put('/api/v1/people/:id/review', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      const body = reviewPersonRequest.safeParse(req.body ?? {})
      if (!p.success || !body.success) return reply.code(400).send({ error: 'Invalid request' })
      const [row] = await db
        .update(businessPeople)
        .set({ review: body.data.review })
        .where(eq(businessPeople.id, p.data.id))
        .returning({ id: businessPeople.id })
      return row ? { data: row } : reply.code(404).send({ error: 'Person not found' })
    })

    app.get('/api/v1/insights', async () => {
      const [insights, pitch] = await Promise.all([learn(db, new Date().toISOString().slice(0, 10)), pitchLessons(db)])
      return { data: { ...insights, pitch } }
    })
  }
