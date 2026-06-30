import { RawEvent } from '../../../persistence/entities/raw-event.entity'

export const LEDGER_PORT = Symbol('LEDGER_PORT')

export interface LedgerPort {
  onEvent(brandId: string, rawEvent: RawEvent): Promise<void>
}
