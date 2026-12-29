import { createDb } from '@meridian/db'
import { findPeopleInStoredPages } from './people-store'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set (check the root .env)')
const { db, pool } = createDb(url)
try {
  const r = await findPeopleInStoredPages(db, console.log)
  console.log(`Read the saved pages of ${r.sites} websites. ${r.withPeople} name an owner or leader.`)
} finally {
  await pool.end()
}
