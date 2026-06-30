import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { IdempotencyKey } from '../../persistence/entities/idempotency-key.entity'
import { IdempotencyRepositoryPort } from '../domain/ports/idempotency.repository.port'

@Injectable()
export class IdempotencyRepository implements IdempotencyRepositoryPort {
  constructor(
    @InjectRepository(IdempotencyKey) private readonly repo: Repository<IdempotencyKey>,
  ) {}

  findByKey(brandId: string, key: string): Promise<IdempotencyKey | null> {
    return this.repo.findOne({ where: { brandId, key } })
  }

  async create(
    brandId: string,
    key: string,
    resourceType: string,
    resourceId: string,
    payloadHash: string,
  ): Promise<IdempotencyKey> {
    const entity = new IdempotencyKey()
    entity.brandId = brandId
    entity.key = key
    entity.resourceType = resourceType
    entity.resourceId = resourceId
    entity.payloadHash = payloadHash
    return this.repo.save(entity)
  }
}
