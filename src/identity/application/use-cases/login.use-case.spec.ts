import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { UnauthorizedError } from '@/common/errors/errors'
import { PasswordHasher } from '../../infrastructure/password.hasher'
import { SessionsRepository } from '../../infrastructure/sessions.repository'
import { UsersRepository } from '../../infrastructure/users.repository'
import { LoginUseCase } from './login.use-case'

describe('LoginUseCase', () => {
  let users: jest.Mocked<UsersRepository>
  let sessions: jest.Mocked<SessionsRepository>
  let hasher: jest.Mocked<PasswordHasher>
  let jwt: jest.Mocked<JwtService>
  let config: { get: jest.Mock }
  let useCase: LoginUseCase

  const storedUser = {
    id: 'u1',
    brandId: 'brandA',
    email: 'a@x.com',
    passwordHash: 'hash',
    role: 'user',
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  beforeEach(() => {
    users = {
      findById: jest.fn(),
      findByEmail: jest.fn(),
      existsByEmail: jest.fn(),
      create: jest.fn(),
    } as unknown as jest.Mocked<UsersRepository>
    sessions = {
      create: jest.fn(),
      findByJti: jest.fn(),
      revoke: jest.fn(),
    } as unknown as jest.Mocked<SessionsRepository>
    hasher = {
      hash: jest.fn(),
      compare: jest.fn(),
    } as unknown as jest.Mocked<PasswordHasher>
    jwt = {
      signAsync: jest.fn(),
    } as unknown as jest.Mocked<JwtService>
    config = {
      get: jest.fn((key: string) => (key === 'JWT_EXPIRES_IN' ? '1h' : undefined)),
    }
    useCase = new LoginUseCase(users, sessions, hasher, jwt, config as unknown as ConfigService)
  })

  it('returns an AuthResponseDto, creates a session and signs a jwt when credentials are valid', async () => {
    users.findByEmail.mockResolvedValue(storedUser)
    hasher.compare.mockResolvedValue(true)
    sessions.create.mockResolvedValue({ id: 's1' } as any)
    jwt.signAsync.mockResolvedValue('signed-token')

    const result = await useCase.execute('brandA', {
      email: 'a@x.com',
      password: 'password123',
    })

    expect(result).toEqual({
      accessToken: 'signed-token',
      tokenType: 'bearer',
      expiresIn: 3600,
    })
    expect(sessions.create).toHaveBeenCalledTimes(1)
    expect(sessions.create).toHaveBeenCalledWith(
      'brandA',
      'u1',
      expect.any(String),
      expect.any(Date),
    )
    expect(jwt.signAsync).toHaveBeenCalledTimes(1)
    const payload = jwt.signAsync.mock.calls[0][0] as Record<string, string>
    expect(payload).toMatchObject({
      sub: 'u1',
      email: 'a@x.com',
      brandId: 'brandA',
    })
    expect(payload.jti).toEqual(expect.any(String))
  })

  it('throws UnauthorizedError and does not create a session when the password is wrong', async () => {
    users.findByEmail.mockResolvedValue(storedUser)
    hasher.compare.mockResolvedValue(false)

    await expect(
      useCase.execute('brandA', { email: 'a@x.com', password: 'wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedError)

    expect(sessions.create).not.toHaveBeenCalled()
    expect(jwt.signAsync).not.toHaveBeenCalled()
  })

  it('throws UnauthorizedError when the email is unknown', async () => {
    users.findByEmail.mockResolvedValue(null)

    await expect(
      useCase.execute('brandA', { email: 'nope@x.com', password: 'password123' }),
    ).rejects.toBeInstanceOf(UnauthorizedError)

    expect(sessions.create).not.toHaveBeenCalled()
    expect(jwt.signAsync).not.toHaveBeenCalled()
  })
})
