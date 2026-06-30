import { Injectable, Inject } from '@nestjs/common'
import { InjectDataSource } from '@nestjs/typeorm'
import { Logger } from 'nestjs-pino'
import { createHash } from 'crypto'
import { DataSource, QueryFailedError } from 'typeorm'
import { CallbackPayloadDto } from '../dto/callback-payload.dto'
import { CallbackResultDto } from '../dto/callback-result.dto'
import { LEDGER_PORT, LedgerPort } from '../../domain/ports/ledger.port'
import { CallbackType } from '../../domain/types'
import {
  RawEvent,
  RawEventStatus,
} from '../../../persistence/entities/raw-event.entity'
import { IdempotencyRepository } from '../../infrastructure/idempotency.repository'
import { RawEventsRepository } from '../../infrastructure/raw-events.repository'

export interface HandleCallbackInput {
  brandId: string
  type: CallbackType
  provider: string
  payload: CallbackPayloadDto
  headers: Record<string, unknown>
  idempotencyKeyHeader?: string
}

type Outcome = {
  replay: boolean
  id: string
  status: RawEventStatus
  rawEvent: RawEvent | null
}

@Injectable()
export class HandleCallbackUseCase {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly rawEvents: RawEventsRepository,
    private readonly idempotency: IdempotencyRepository,
    @Inject(LEDGER_PORT) private readonly ledger: LedgerPort,
    private readonly logger: Logger,
  ) {}

  async execute(input: HandleCallbackInput): Promise<CallbackResultDto> {
    const { brandId, type, provider, payload, headers } = input
    const payloadHash = this.hashPayload(payload)
    const key = this.deriveKey(input)

    let outcome: Outcome
    try {
      outcome = await this.dataSource.transaction(async () => {
        const existing = await this.idempotency.findByKey(brandId, key)
        if (existing) {
          const loaded = await this.rawEvents.findById(brandId, existing.resourceId)
          return {
            replay: true,
            id: existing.resourceId,
            status: (loaded?.status ?? 'received') as RawEventStatus,
            rawEvent: loaded ?? null,
          }
        }
        const created = await this.rawEvents.create(brandId, {
          type,
          provider,
          providerEventId: payload.providerEventId,
          payload: payload as unknown as Record<string, unknown>,
          headers,
          payloadHash,
          status: 'received',
        })
        await this.idempotency.create(brandId, key, 'raw_event', created.id, payloadHash)
        return {
          replay: false,
          id: created.id,
          status: 'received' as RawEventStatus,
          rawEvent: created,
        }
      })
    } catch (err) {
      if (err instanceof QueryFailedError && (err as { code?: string }).code === '23505') {
        outcome = await this.resolveUniqueViolation(
          brandId,
          key,
          type,
          provider,
          payload.providerEventId,
        )
      } else {
        throw err
      }
    }

    if (outcome.replay) {
      return { id: outcome.id, replay: true, status: outcome.status }
    }

    const raw = outcome.rawEvent
    if (!raw) {
      return { id: outcome.id, replay: false, status: outcome.status }
    }

    try {
      await this.ledger.onEvent(brandId, raw)
      await this.rawEvents.updateStatus(brandId, raw.id, 'processed')
      return { id: raw.id, replay: false, status: 'processed' }
    } catch (ledgerErr) {
      this.logger.error({
        msg: 'ledger.onEvent failed; raw_event persisted for later processing',
        brandId,
        rawEventId: raw.id,
        err:
          ledgerErr instanceof Error
            ? { message: ledgerErr.message, name: ledgerErr.name }
            : String(ledgerErr),
      })
      await this.rawEvents.updateStatus(brandId, raw.id, 'failed')
      return { id: raw.id, replay: false, status: 'failed' }
    }
  }

  private async resolveUniqueViolation(
    brandId: string,
    key: string,
    type: CallbackType,
    provider: string,
    providerEventId: string,
  ): Promise<Outcome> {
    const byKey = await this.idempotency.findByKey(brandId, key)
    if (byKey) {
      const loaded = await this.rawEvents.findById(brandId, byKey.resourceId)
      return {
        replay: true,
        id: byKey.resourceId,
        status: (loaded?.status ?? 'received') as RawEventStatus,
        rawEvent: loaded ?? null,
      }
    }
    const byEvent = await this.rawEvents.findByProviderEventId(
      brandId,
      type,
      provider,
      providerEventId,
    )
    if (byEvent) {
      return { replay: true, id: byEvent.id, status: byEvent.status, rawEvent: byEvent }
    }
    throw new Error('unique violation could not be resolved to an existing record')
  }

  private hashPayload(payload: CallbackPayloadDto): string {
    const canonical = JSON.stringify({
      providerEventId: payload.providerEventId,
      amount: payload.amount,
      currency: payload.currency,
      reference: payload.reference ?? null,
      occurredAt: payload.occurredAt ?? null,
    })
    return createHash('sha256').update(canonical).digest('hex')
  }

  private deriveKey(input: HandleCallbackInput): string {
    const header = input.idempotencyKeyHeader?.trim()
    if (header && header.length > 0) {
      return header
    }
    return `${input.type}:${input.provider}:${input.payload.providerEventId}`
  }
}
