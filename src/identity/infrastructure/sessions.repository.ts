import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { Session } from '../../persistence/entities/session.entity'
import { SessionRepositoryPort } from '../domain/ports/session.repository.port'

@Injectable()
export class SessionsRepository implements SessionRepositoryPort {
  constructor(
    @InjectRepository(Session) private readonly repo: Repository<Session>,
  ) {}

  async create(
    brandId: string,
    userId: string,
    jti: string,
    expiresAt: Date,
  ): Promise<Session> {
    const session = new Session()
    session.brandId = brandId
    session.userId = userId
    session.jti = jti
    session.issuedAt = new Date()
    session.expiresAt = expiresAt
    session.revokedAt = null
    return this.repo.save(session)
  }

  findByJti(brandId: string, jti: string): Promise<Session | null> {
    return this.repo.findOne({ where: { brandId, jti } })
  }

  async revoke(brandId: string, id: string): Promise<void> {
    await this.repo.update({ brandId, id }, { revokedAt: new Date() })
  }
}
