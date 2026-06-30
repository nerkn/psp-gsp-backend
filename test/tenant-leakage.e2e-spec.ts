import { INestApplication } from '@nestjs/common'
import { DataSource } from 'typeorm'
import request from 'supertest'
import { RawEventsRepository } from '../src/callbacks/infrastructure/raw-events.repository'
import { createTestApp, registerAndLogin, truncateAll } from './helpers/e2e-setup'

describe('Tenant leakage isolation (e2e)', () => {
  let app: INestApplication
  let ds: DataSource
  let rawEvents: RawEventsRepository

  beforeAll(async () => {
    app = await createTestApp()
    ds = app.get(DataSource)
    rawEvents = app.get(RawEventsRepository)
    await truncateAll(app)
  })

  afterAll(async () => {
    await app.close()
  })

  it('isolates brands across auth profile, raw_event storage, and idempotency keys', async () => {
    const email = 'a@x.com'
    const password = 'supersecret'
    const payload = { providerEventId: 'shared', amount: 50, currency: 'USD' }
    const server = app.getHttpServer()

    const tokenA = (
      await registerAndLogin(app, 'brandA', email, password)
    ).accessToken

    const brandARes = await request(server)
      .post('/api/webhooks/psp/stripe')
      .set('x-brand-id', 'brandA')
      .set('idempotency-key', 'K1')
      .send(payload)
      .expect(201)
    expect(brandARes.body.replay).toBe(false)
    const rawIdA = brandARes.body.id

    const tokenB = (
      await registerAndLogin(app, 'brandB', email, password)
    ).accessToken

    const brandBRes = await request(server)
      .post('/api/webhooks/psp/stripe')
      .set('x-brand-id', 'brandB')
      .set('idempotency-key', 'K1')
      .send(payload)
      .expect(201)
    expect(brandBRes.body.replay).toBe(false)
    expect(brandBRes.body.id).not.toBe(rawIdA)

    const meB = await request(server)
      .get('/api/profile/me')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200)
    expect(meB.body.email).toBe(email)
    expect(meB.body.brandId).toBe('brandB')

    const meA = await request(server)
      .get('/api/profile/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200)
    expect(meA.body.brandId).toBe('brandA')
    expect(meA.body.id).not.toBe(meB.body.id)

    const brandACount = (
      await ds.query(
        "SELECT count(*)::int AS c FROM raw_events WHERE brand_id = 'brandA'",
      )
    )[0].c
    const brandBCount = (
      await ds.query(
        "SELECT count(*)::int AS c FROM raw_events WHERE brand_id = 'brandB'",
      )
    )[0].c
    expect(brandACount).toBe(1)
    expect(brandBCount).toBe(1)

    const brandBRow = await rawEvents.findByProviderEventId(
      'brandB',
      'psp',
      'stripe',
      'shared',
    )
    expect(brandBRow).not.toBeNull()
    expect(brandBRow!.id).not.toBe(rawIdA)
    const brandARow = await rawEvents.findByProviderEventId(
      'brandA',
      'psp',
      'stripe',
      'shared',
    )
    expect(brandARow).not.toBeNull()
    expect(brandARow!.id).toBe(rawIdA)

    const idemRows = await ds.query(
      "SELECT brand_id, key FROM idempotency_keys WHERE key = 'K1' ORDER BY brand_id",
    )
    expect(idemRows).toHaveLength(2)
    expect(idemRows.map((r: { brand_id: string }) => r.brand_id)).toEqual([
      'brandA',
      'brandB',
    ])
  })
})
