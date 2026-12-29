import cors from '@fastify/cors'
import type { Db } from '@meridian/db'
import type { Boss } from '@meridian/queue'
import type { Config } from '@meridian/shared'
import Fastify from 'fastify'
import { healthRoutes } from './routes/health'
import { jobRoutes } from './routes/jobs'
import { workspaceRoutes } from './routes/workspaces'
import { discoveryRoutes } from './routes/discovery'
import { businessRoutes } from './routes/businesses'
import { investigationRoutes } from './routes/investigations'
import { auditRoutes } from './routes/audits'
import { browserRoutes } from './routes/browser'
import multipart from '@fastify/multipart'
import { reportSettingsRoutes } from './routes/report-settings'
import { reportRoutes } from './routes/report'
import { businessReportRoutes } from './routes/business-report'
import { leadRoutes } from './routes/leads'
import { peopleRoutes } from './routes/people'
import { pitchRoutes } from './routes/pitches'

export type AppDeps = {
  config: Config
  db: Db
  boss: Boss
  checkDb: () => Promise<void>
}

export async function buildApp({ config, db, boss, checkDb }: AppDeps) {
  const app = Fastify({
    logger:
      config.NODE_ENV === 'development'
        ? {
            level: config.LOG_LEVEL,
            transport: {
              target: 'pino-pretty',
              options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
            },
          }
        : { level: config.LOG_LEVEL },
  })

  await app.register(cors, {
    origin: [`http://localhost:${config.WEB_PORT}`, `http://127.0.0.1:${config.WEB_PORT}`],
  })

  await app.register(healthRoutes(checkDb))
  await app.register(workspaceRoutes(db))
  await app.register(jobRoutes(boss))
  await app.register(discoveryRoutes(db, boss))
  await app.register(businessRoutes(db))
  await app.register(investigationRoutes(db, boss))
  await app.register(auditRoutes(db, boss))
  await app.register(browserRoutes(db, boss))
  await app.register(multipart, { limits: { fileSize: 2 * 1024 * 1024 } }) // 2 MB, logos only
  await app.register(reportSettingsRoutes(db))
  await app.register(reportRoutes(db))
  await app.register(businessReportRoutes(db))
  await app.register(leadRoutes(db))
  await app.register(peopleRoutes(db, boss))
  await app.register(pitchRoutes(db))

  return app
}