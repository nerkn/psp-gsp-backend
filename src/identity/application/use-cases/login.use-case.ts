import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { v4 as randomUUID } from 'uuid'
import { UnauthorizedError } from '../../../common/errors/errors'
import { AuthResponseDto } from '../dto/auth-response.dto'
import { LoginDto } from '../dto/login.dto'
import { PasswordHasher } from '../../infrastructure/password.hasher'
import { SessionsRepository } from '../../infrastructure/sessions.repository'
import { UsersRepository } from '../../infrastructure/users.repository'

function parseExpiresInSeconds(raw: string | undefined): number {
  if (!raw) return 3600
  const match = /^(\d+)\s*(h|m|s)?$/i.exec(raw.trim())
  if (!match) return 3600
  const n = Number(match[1])
  const unit = (match[2] ?? 's').toLowerCase()
  if (unit === 'h') return n * 3600
  if (unit === 'm') return n * 60
  return n
}

@Injectable()
export class LoginUseCase {
  constructor(
    private readonly users: UsersRepository,
    private readonly sessions: SessionsRepository,
    private readonly hasher: PasswordHasher,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async execute(brandId: string, dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.users.findByEmail(brandId, dto.email)
    if (!user) {
      throw new UnauthorizedError('Invalid credentials')
    }
    const valid = await this.hasher.compare(dto.password, user.passwordHash)
    if (!valid) {
      throw new UnauthorizedError('Invalid credentials')
    }

    const expiresIn = parseExpiresInSeconds(this.config.get<string>('JWT_EXPIRES_IN'))
    const expiresAt = new Date(Date.now() + expiresIn * 1000)
    const jti = randomUUID()
    await this.sessions.create(user.brandId, user.id, jti, expiresAt)

    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, brandId: user.brandId, jti },
      { expiresIn },
    )

    return { accessToken, tokenType: 'bearer', expiresIn }
  }
}
