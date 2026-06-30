import { Logger } from 'nestjs-pino'
import { DataSource } from 'typeorm'
import { CallbackPayloadDto } from '../dto/callback-payload.dto'
import { IdempotencyRepository } from '../../infrastructure/idempotency.repository'
import { RawEventsRepository } from '../../infrastructure/raw-events.repository'
import { LedgerPort } from '../../domain/ports/ledger.port'
import { HandleCallbackUseCase } from './handle-callback.use-case'

describe('HandleCallbackUseCase', () => {
  let rawEvents: jest.Mocked<RawEventsRepository>
  let idempotency: jest.Mocked<IdempotencyRepository>
  let ledger: jest.Mocked<LedgerPort>
  let dataSource: { transaction: jest.Mock }
  let logger: jest.Mocked<Logger>
  let useCase: HandleCallbackUseCase

  const payload = (): CallbackPayloadDto => {
    const p = new CallbackPayloadDto()
    p.providerEventId = 'evt_1'
    p.amount = 100
    p.currency = 'USD'
    return p
  }

  const baseInput = () => ({
    brandId: 'brandA',
    type: 'psp' as const,
    provider: 'stripe',
    payload: payload(),
    headers: { 'user-agent': 'jest' },
    idempotencyKeyHeader: 'k1',
  })

  beforeEach(() => {
    rawEvents = {
      create: jest.fn(),
      findById: jest.fn(),
      findByProviderEventId: jest.fn(),
      updateStatus: jest.fn(),
    } as unknown as jest.Mocked<RawEventsRepository>
    idempotency = {
      findByKey: jest.fn(),
      create: jest.fn(),
    } as unknown as jest.Mocked<IdempotencyRepository>
    ledger = { onEvent: jest.fn() } as unknown as jest.Mocked<LedgerPort>
    dataSource = {
      transaction: jest.fn((cb: (manager: unknown) => unknown) => cb({})),
    }
    logger = {
      error: jest.fn(),
      warn: jest.fn(),
      info: jest.fn(),
      log: jest.fn(),
      debug: jest.fn(),
      verbose: jest.fn(),
      fatal: jest.fn(),
    } as unknown as jest.Mocked<Logger>

    useCase = new HandleCallbackUseCase(
      dataSource as unknown as DataSource,
      rawEvents,
      idempotency,
      ledger,
      logger,
    )
  })

  it('creates a raw event + idempotency key, calls the ledger once, returns replay:false processed', async () => {
    idempotency.findByKey.mockResolvedValue(null)
    rawEvents.create.mockResolvedValue({
      id: 'raw-new',
      brandId: 'brandA',
      status: 'received',
    } as never)
    idempotency.create.mockResolvedValue({
      id: 'idem-1',
      resourceId: 'raw-new',
    } as never)
    ledger.onEvent.mockResolvedValue(undefined)

    const result = await useCase.execute(baseInput())

    expect(rawEvents.create).toHaveBeenCalledTimes(1)
    expect(rawEvents.create).toHaveBeenCalledWith(
      'brandA',
      expect.objectContaining({
        type: 'psp',
        provider: 'stripe',
        providerEventId: 'evt_1',
        status: 'received',
      }),
    )
    expect(idempotency.create).toHaveBeenCalledWith(
      'brandA',
      'k1',
      'raw_event',
      'raw-new',
      expect.any(String),
    )
    expect(ledger.onEvent).toHaveBeenCalledTimes(1)
    expect(ledger.onEvent).toHaveBeenCalledWith(
      'brandA',
      expect.objectContaining({ id: 'raw-new' }),
    )
    expect(rawEvents.updateStatus).toHaveBeenCalledWith('brandA', 'raw-new', 'processed')
    expect(result).toEqual({ id: 'raw-new', replay: false, status: 'processed' })
  })

  it('returns replay:true without creating anything or calling the ledger when the key exists', async () => {
    idempotency.findByKey.mockResolvedValue({
      id: 'idem-1',
      key: 'k1',
      brandId: 'brandA',
      resourceId: 'raw-1',
    } as never)
    rawEvents.findById.mockResolvedValue({
      id: 'raw-1',
      brandId: 'brandA',
      status: 'received',
    } as never)

    const result = await useCase.execute(baseInput())

    expect(rawEvents.create).not.toHaveBeenCalled()
    expect(idempotency.create).not.toHaveBeenCalled()
    expect(ledger.onEvent).not.toHaveBeenCalled()
    expect(rawEvents.updateStatus).not.toHaveBeenCalled()
    expect(result).toEqual({ id: 'raw-1', replay: true, status: 'received' })
  })

  it('returns replay:false with status failed and does not throw when the ledger throws', async () => {
    idempotency.findByKey.mockResolvedValue(null)
    rawEvents.create.mockResolvedValue({
      id: 'raw-2',
      brandId: 'brandA',
      status: 'received',
    } as never)
    idempotency.create.mockResolvedValue({
      id: 'idem-2',
      resourceId: 'raw-2',
    } as never)
    ledger.onEvent.mockRejectedValue(new Error('ledger down'))

    const result = await useCase.execute(baseInput())

    expect(ledger.onEvent).toHaveBeenCalledTimes(1)
    expect(rawEvents.updateStatus).toHaveBeenCalledWith('brandA', 'raw-2', 'failed')
    expect(logger.error).toHaveBeenCalledTimes(1)
    expect(result).toEqual({ id: 'raw-2', replay: false, status: 'failed' })
  })
})
