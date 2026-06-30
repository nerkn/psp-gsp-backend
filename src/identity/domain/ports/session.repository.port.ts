import { Session } from '../../../persistence/entities/session.entity'

export interface SessionRepositoryPort {
  create(
    brandId: string,
    userId: string,
    jti: string,
    expiresAt: Date,
  ): Promise<Session>
  findByJti(brandId: string, jti: string): Promise<Session | null>
  revoke(brandId: string, id: string): Promise<void>
}
