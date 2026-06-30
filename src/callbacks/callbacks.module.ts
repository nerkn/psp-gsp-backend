import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { IdempotencyKey } from '../persistence/entities/idempotency-key.entity'
import { RawEvent } from '../persistence/entities/raw-event.entity'
import { HandleCallbackUseCase } from './application/use-cases/handle-callback.use-case'
import { LEDGER_PORT } from './domain/ports/ledger.port'
import { IdempotencyRepository } from './infrastructure/idempotency.repository'
import { NoOpLedgerAdapter } from './infrastructure/no-op-ledger.adapter'
import { RawEventsRepository } from './infrastructure/raw-events.repository'
import { WebhooksController } from './presentation/controllers/webhooks.controller'

@Module({
  imports: [TypeOrmModule.forFeature([RawEvent, IdempotencyKey])],
  providers: [
    RawEventsRepository,
    IdempotencyRepository,
    HandleCallbackUseCase,
    { provide: LEDGER_PORT, useClass: NoOpLedgerAdapter },
  ],
  controllers: [WebhooksController],
  exports: [HandleCallbackUseCase],
})
export class CallbacksModule {}
