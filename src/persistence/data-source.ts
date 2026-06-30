import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { DataSource } from 'typeorm'

function loadEnvFile() {
  const envPath = resolve(process.cwd(), '.env')
  if (!existsSync(envPath)) return
  const content = readFileSync(envPath, 'utf8')
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

loadEnvFile()

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER ?? 'hireband',
  password: process.env.DB_PASSWORD ?? 'hireband',
  database: process.env.DB_NAME ?? 'hireband',
  entities: ['src/persistence/entities/*.entity.{ts,js}'],
  migrations: ['src/persistence/migrations/*.{ts,js}'],
  synchronize: false,
  logging: false,
})
