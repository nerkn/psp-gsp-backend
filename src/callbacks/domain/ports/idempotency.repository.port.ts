import { IdempotencyKey } from '../../../persistence/entities/idempotency-key.entity'

export interface IdempotencyRepositoryPort {
  findByKey(brandId: string, key: string): Promise<IdempotencyKey | null>
  create(
    brandId: string,
    key: string,
    resourceType: string,
    resourceId: string,
    payloadHash: string,
  ): Promise<IdempotencyKey>
}
