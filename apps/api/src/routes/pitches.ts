import { workspaces, type Db } from '@meridian/db'
import {
  dropDraft, editPitch, getPitch, listPitches, markSent, saveSignature, signatureOf, writeMany, writePitch,
} from '@meridian/pitch'
import {
  bulkPitchRequest, editPitchRequest, pitchListQuery, pitchSentRequest, pitchSettingsRequest, uuidParam, writePitchRequest,
} from '@meridian/shared'
import type { FastifyPluginAsync } from 'fastify'

const WHY_NOT: Record<string, string> = {
  not_checked: 'Analyse their website first, so there is something true to say.',
  could_not_check: 'Their website could not be checked, so look at it yourself before writing.',
  nothing_to_say: 'We found nothing worth writing to them about.',
  blocked: 'This lead must not be contacted.',
}

/** Writing to leads. Nothing in here sends anything. */
export const pitchRoutes =
  (db: Db): FastifyPluginAsync =>
  async (app) => {
    const workspaceId = async () => (await db.select({ id: workspaces.id }).from(workspaces).limit(1))[0]?.id

    app.get('/api/v1/pitch-settings', async () => {
      const ws = await workspaceId()
      return { data: { signature: ws ? await signatureOf(db, ws) : '' } }
    })
    app.put('/api/v1/pitch-settings', async (req, reply) => {
      const body = pitchSettingsRequest.safeParse(req.body ?? {})
      if (!body.success) return reply.code(400).send({ error: 'Invalid payload', issues: body.error.issues })
      const ws = await workspaceId()
      if (!ws) return reply.code(409).send({ error: 'No workspace exists. Run pnpm db:seed.' })
      await saveSignature(db, ws, body.data.signature)
      return { data: { signature: body.data.signature.trim() } }
    })

    app.get('/api/v1/pitches', async (req, reply) => {
      const q = pitchListQuery.safeParse(req.query)
      if (!q.success) return reply.code(400).send({ error: 'Invalid query', issues: q.error.issues })
      const { rows, total } = await listPitches(db, q.data)
      return { data: rows, page: { limit: q.data.limit, offset: q.data.offset, total } }
    })
    app.post('/api/v1/pitches', async (req, reply) => {
      const body = bulkPitchRequest.safeParse(req.body ?? {})
      if (!body.success) return reply.code(400).send({ error: 'Invalid payload', issues: body.error.issues })
      return reply.code(201).send({ data: await writeMany(db, body.data) })
    })

    app.get('/api/v1/businesses/:id/pitch', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      if (!p.success) return reply.code(400).send({ error: 'Invalid id' })
      const data = await getPitch(db, p.data.id)
      return data ? { data } : reply.code(404).send({ error: 'Business not found' })
    })
    app.post('/api/v1/businesses/:id/pitch', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      const body = writePitchRequest.safeParse(req.body ?? {})
      if (!p.success || !body.success) return reply.code(400).send({ error: 'Invalid request' })
      const r = await writePitch(db, p.data.id, body.data)
      if (r === 'missing') return reply.code(404).send({ error: 'Business not found' })
      if (r !== 'ok') return reply.code(409).send({ error: WHY_NOT[r] ?? 'This cannot be written yet.' })
      return reply.code(201).send({ data: await getPitch(db, p.data.id) })
    })
    app.put('/api/v1/businesses/:id/pitch', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      const body = editPitchRequest.safeParse(req.body ?? {})
      if (!p.success || !body.success) return reply.code(400).send({ error: 'Invalid request' })
      if (!(await editPitch(db, p.data.id, body.data))) return reply.code(404).send({ error: 'There is no draft' })
      return { data: await getPitch(db, p.data.id) }
    })
    app.delete('/api/v1/businesses/:id/pitch', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      if (!p.success) return reply.code(400).send({ error: 'Invalid id' })
      await dropDraft(db, p.data.id)
      return reply.code(204).send()
    })
    app.post('/api/v1/businesses/:id/pitch/sent', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      const body = pitchSentRequest.safeParse(req.body ?? {})
      if (!p.success || !body.success) return reply.code(400).send({ error: 'Invalid request' })
      const r = await markSent(db, p.data.id, body.data)
      if (r === 'missing') return reply.code(404).send({ error: 'There is no draft' })
      if (r !== 'ok') return reply.code(409).send(r)
      return { data: await getPitch(db, p.data.id) }
    })
  }
