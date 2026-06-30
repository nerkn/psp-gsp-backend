import { Injectable } from '@nestjs/common'
import { Logger } from 'nestjs-pino'
import { LedgerPort } from '../domain/ports/ledger.port'

@Injectable()
export class NoOpLedgerAdapter implements LedgerPort {
  constructor(private readonly logger: Logger) {}

  async onEvent(brandId: string, rawEvent: { id: string }): Promise<void> {
    this.logger.log(
      `ledger: queued raw_event ${rawEvent.id} for brand ${brandId} (no-op stub; balances handled by future ledger service)`,
    )
  }
}
