import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import {
  RawEvent,
  RawEventStatus,
  RawEventType,
} from '../../persistence/entities/raw-event.entity'
import {
  RawEventCreateData,
  RawEventRepositoryPort,
} from '../domain/ports/raw-event.repository.port'

@Injectable()
export class RawEventsRepository implements RawEventRepositoryPort {
  constructor(
    @InjectRepository(RawEvent) private readonly repo: Repository<RawEvent>,
  ) {}

  async create(brandId: string, data: RawEventCreateData): Promise<RawEvent> {
    const entity = new RawEvent()
    entity.brandId = brandId
    entity.type = data.type
    entity.provider = data.provider
    entity.providerEventId = data.providerEventId
    entity.payload = data.payload
    entity.headers = data.headers
    entity.payloadHash = data.payloadHash
    entity.status = data.status
    return this.repo.save(entity)
  }

  findById(brandId: string, id: string): Promise<RawEvent | null> {
    return this.repo.findOne({ where: { brandId, id } })
  }

  findByProviderEventId(
    brandId: string,
    type: RawEventType,
    provider: string,
    providerEventId: string,
  ): Promise<RawEvent | null> {
    return this.repo.findOne({
      where: { brandId, type, provider, providerEventId },
    })
  }

  async updateStatus(brandId: string, id: string, status: RawEventStatus): Promise<void> {
    await this.repo.update({ brandId, id }, { status })
  }
}
