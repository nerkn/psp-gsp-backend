import {
  RawEvent,
  RawEventStatus,
  RawEventType,
} from '../../../persistence/entities/raw-event.entity'

export interface RawEventCreateData {
  type: RawEventType
  provider: string
  providerEventId: string | null
  payload: Record<string, unknown>
  headers: Record<string, unknown>
  payloadHash: string
  status: RawEventStatus
}

export interface RawEventRepositoryPort {
  create(brandId: string, data: RawEventCreateData): Promise<RawEvent>
  findById(brandId: string, id: string): Promise<RawEvent | null>
  findByProviderEventId(
    brandId: string,
    type: RawEventType,
    provider: string,
    providerEventId: string,
  ): Promise<RawEvent | null>
  updateStatus(brandId: string, id: string, status: RawEventStatus): Promise<void>
}
