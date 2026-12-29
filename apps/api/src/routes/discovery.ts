import { workspaces, type Db } from '@meridian/db'
import {
  PRESETS, attachJob, countRuns, createRun, findActiveRun, getRun, importLeads, isPresetId, listRuns, markFailed,
} from '@meridian/discovery'
import type { Boss } from '@meridian/queue'
import { QUEUES, discoverySearchRequest, importLeadsRequest, pagingQuery, uuidParam } from '@meridian/shared'
import type { FastifyPluginAsync } from 'fastify'

export const discoveryRoutes =
  (db: Db, boss: Boss): FastifyPluginAsync =>
  async (app) => {
    app.get('/api/v1/discovery/presets', async () => ({
      data: Object.entries(PRESETS).map(([id, p]) => ({
        id, label: p.label, industry: p.industry, niche: p.niche,
      })),
    }))

    app.post('/api/v1/discovery/searches', async (req, reply) => {
      const parsed = discoverySearchRequest.safeParse(req.body ?? {})
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Invalid payload', issues: parsed.error.issues })
      }
      if (!isPresetId(parsed.data.preset)) {
        return reply.code(400).send({
          error: `Unknown preset "${parsed.data.preset}"`,
          presets: Object.keys(PRESETS),
        })
      }
      let workspaceId = parsed.data.workspaceId
      if (!workspaceId) {
        const [ws] = await db.select({ id: workspaces.id }).from(workspaces).limit(1)
        if (!ws) return reply.code(409).send({ error: 'No workspace exists. Run pnpm db:seed.' })
        workspaceId = ws.id
      }

      const request = {
        workspaceId,
        preset: parsed.data.preset,
        countryCode: parsed.data.countryCode,
        city: parsed.data.city,
        useCache: parsed.data.useCache,
      }
      const activeId = await findActiveRun(db, request)
      if (activeId) return reply.code(409).send({ error: 'This search is already waiting or running', runId: activeId })

      const runId = await createRun(db, request)
      const jobId = await boss.send(QUEUES.discoverySearch, { ...parsed.data, workspaceId, runId })
      if (!jobId) {
        await markFailed(db, runId, 'The queue did not create a job')
        return reply.code(500).send({ error: 'Job was not created', runId })
      }
      await attachJob(db, runId, jobId)
      return reply.code(202).send({ data: { runId, jobId } })
    })

    // Addresses the operator found elsewhere, e.g. an Instagram seller. Small enough to do while they wait.
    app.post('/api/v1/discovery/imports', async (req, reply) => {
      const parsed = importLeadsRequest.safeParse(req.body ?? {})
      if (!parsed.success) return reply.code(400).send({ error: 'Invalid payload', issues: parsed.error.issues })
      const { preset, ...rest } = parsed.data
      if (preset && !isPresetId(preset)) return reply.code(400).send({ error: `Unknown preset "${preset}"` })
      const [ws] = await db.select({ id: workspaces.id }).from(workspaces).limit(1)
      if (!ws) return reply.code(409).send({ error: 'No workspace exists. Run pnpm db:seed.' })
      const data = await importLeads(db, {
        ...rest, workspaceId: ws.id, preset: preset && isPresetId(preset) ? preset : undefined,
      })
      return reply.code(data.runId ? 201 : 200).send({ data })
    })

    app.get('/api/v1/discovery/runs', async (req, reply) => {
      const q = pagingQuery.safeParse(req.query)
      if (!q.success) return reply.code(400).send({ error: 'Invalid query', issues: q.error.issues })
      return { data: await listRuns(db, q.data), page: { ...q.data, total: await countRuns(db) } }
    })

    app.get('/api/v1/discovery/runs/:id', async (req, reply) => {
      const p = uuidParam.safeParse(req.params)
      if (!p.success) return reply.code(400).send({ error: 'Invalid id' })
      const run = await getRun(db, p.data.id)
      if (!run) return reply.code(404).send({ error: 'Run not found' })
      return { data: run }
    })

    // Raw queue state, kept for debugging
    app.get<{ Params: { id: string } }>('/api/v1/discovery/searches/:id', async (req, reply) => {
      const job = await boss.getJobById(QUEUES.discoverySearch, req.params.id)
      if (!job) return reply.code(404).send({ error: 'Job not found' })
      return {
        data: {
          id: job.id, state: job.state, retryCount: job.retryCount,
          createdOn: job.createdOn, startedOn: job.startedOn, completedOn: job.completedOn,
          output: job.output,
        },
      }
    })
  }