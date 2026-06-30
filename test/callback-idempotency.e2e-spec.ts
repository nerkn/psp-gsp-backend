import { INestApplication } from '@nestjs/common'
import { DataSource } from 'typeorm'
import request from 'supertest'
import { createTestApp, truncateAll } from './helpers/e2e-setup'

describe('Callback idempotency (e2e)', () => {
  let app: INestApplication
  let ds: DataSource

  beforeAll(async () => {
    app = await createTestApp()
    ds = app.get(DataSource)
    await truncateAll(app)
  })

  afterAll(async () => {
    await app.close()
  })

  it('replays on duplicate idempotency-key, derives key when omitted, and isolates distinct payloads', async () => {
    const base = { providerEventId: 'evt-1', amount: 100, currency: 'USD' }
    const server = app.getHttpServer()

    const first = await request(server)
      .post('/api/webhooks/psp/stripe')
      .set('x-brand-id', 'brandA')
      .set('idempotency-key', 'K1')
      .send(base)
      .expect(201)
    expect(first.body.replay).toBe(false)
    const savedId = first.body.id
    expect(savedId).toEqual(expect.any(String))

    const replay = await request(server)
      .post('/api/webhooks/psp/stripe')
      .set('x-brand-id', 'brandA')
      .set('idempotency-key', 'K1')
      .send(base)
      .expect(200)
    expect(replay.body.replay).toBe(true)
    expect(replay.body.id).toBe(savedId)

    const derived = await request(server)
      .post('/api/webhooks/psp/stripe')
      .set('x-brand-id', 'brandA')
      .send(base)
      .expect(200)
    expect(derived.body.replay).toBe(true)
    expect(derived.body.id).toBe(savedId)

    const fresh = await request(server)
      .post('/api/webhooks/psp/stripe')
      .set('x-brand-id', 'brandA')
      .set('idempotency-key', 'K2')
      .send({ providerEventId: 'evt-2', amount: 200, currency: 'USD' })
      .expect(201)
    expect(fresh.body.replay).toBe(false)
    expect(fresh.body.id).not.toBe(savedId)

    const rawRows = await ds.query(
      "SELECT id, provider_event_id, status FROM raw_events WHERE brand_id = 'brandA' ORDER BY provider_event_id",
    )
    expect(rawRows).toHaveLength(2)

    const idemRows = await ds.query(
      "SELECT key FROM idempotency_keys WHERE brand_id = 'brandA' ORDER BY key",
    )
    expect(idemRows.map((r: { key: string }) => r.key)).toEqual(['K1', 'K2'])

    const k1 = await ds.query(
      "SELECT status FROM raw_events WHERE brand_id = 'brandA' AND provider_event_id = 'evt-1'",
    )
    expect(k1[0].status).toBe('processed')
  })
})
