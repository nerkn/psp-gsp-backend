import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'
import { UnauthorizedError } from '../../common/errors/errors'
import { SessionsRepository } from './sessions.repository'

export interface AuthenticatedUser {
  id: string
  email: string
  brandId: string
  jti: string
  sessionId: string
}

interface JwtPayload {
  sub: string
  email: string
  brandId: string
  jti: string
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly sessions: SessionsRepository,
  ) {
    super({
      secretOrKey: config.get<string>('JWT_SECRET'),
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
    })
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const session = await this.sessions.findByJti(payload.brandId, payload.jti)
    if (!session || session.revokedAt || session.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedError('Session invalid or expired')
    }
    return {
      id: payload.sub,
      email: payload.email,
      brandId: payload.brandId,
      jti: payload.jti,
      sessionId: session.id,
    }
  }
}
