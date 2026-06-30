import { INestApplication } from '@nestjs/common'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import request from 'supertest'
import { CallbackPayloadDto } from '../src/callbacks/application/dto/callback-payload.dto'
import { createTestApp, truncateAll } from './helpers/e2e-setup'

async function errorPropsOf(obj: Record<string, unknown>): Promise<string[]> {
  const instance = plainToInstance(CallbackPayloadDto, obj)
  const errors = await validate(instance)
  return errors.map((e) => e.property)
}

describe('Webhook payload contract (e2e)', () => {
  let app: INestApplication

  beforeAll(async () => {
    app = await createTestApp()
    await truncateAll(app)
  })

  afterAll(async () => {
    await app.close()
  })

  describe('DTO contract (class-validator)', () => {
    it('accepts a fully valid payload', async () => {
      const errors = await errorPropsOf({
        providerEventId: 'evt-1',
        amount: 100,
        currency: 'USD',
      })
      expect(errors).toHaveLength(0)
    })

    it('rejects a payload missing amount and currency', async () => {
      const errors = await errorPropsOf({ providerEventId: 'x' })
      expect(errors).toEqual(expect.arrayContaining(['amount', 'currency']))
    })

    it('rejects a non-numeric amount', async () => {
      const errors = await errorPropsOf({
        providerEventId: 'x',
        amount: 'notanumber',
        currency: 'USD',
      })
      expect(errors).toContain('amount')
    })

    it('rejects a currency with the wrong length', async () => {
      const errors = await errorPropsOf({
        providerEventId: 'x',
        amount: 1,
        currency: 'US',
      })
      expect(errors).toContain('currency')
    })

    it('rejects a malformed occurredAt timestamp', async () => {
      const errors = await errorPropsOf({
        providerEventId: 'x',
        amount: 1,
        currency: 'USD',
        occurredAt: 'not-a-date',
      })
      expect(errors).toContain('occurredAt')
    })
  })

  describe('HTTP contract (supertest)', () => {
    it('returns 201 for a valid payload', async () => {
      await request(app.getHttpServer())
        .post('/api/webhooks/psp/stripe')
        .set('x-brand-id', 'brandContract')
        .send({ providerEventId: 'evt-ok', amount: 1, currency: 'USD' })
        .expect(201)
    })

    it('returns a VALIDATION envelope when amount and currency are missing', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/webhooks/psp/stripe')
        .set('x-brand-id', 'brandContract')
        .send({ providerEventId: 'x' })
      expect([400, 422]).toContain(res.status)
      expect(res.body.code).toBe('VALIDATION')
      expect(res.body.message).toMatch(/amount/i)
      expect(res.body.message).toMatch(/currency/i)
    })

    it('returns a VALIDATION envelope for unknown fields (forbidNonWhitelisted)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/webhooks/psp/stripe')
        .set('x-brand-id', 'brandContract')
        .send({ providerEventId: 'x', amount: 1, currency: 'USD', hax: '1' })
      expect([400, 422]).toContain(res.status)
      expect(res.body.code).toBe('VALIDATION')
    })
  })
})
