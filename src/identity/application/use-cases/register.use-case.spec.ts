import { ConflictError } from '@/common/errors/errors'
import { PasswordHasher } from '../../infrastructure/password.hasher'
import { UsersRepository } from '../../infrastructure/users.repository'
import { RegisterUseCase } from './register.use-case'

describe('RegisterUseCase', () => {
  let users: jest.Mocked<UsersRepository>
  let hasher: jest.Mocked<PasswordHasher>
  let useCase: RegisterUseCase

  beforeEach(() => {
    users = {
      findById: jest.fn(),
      findByEmail: jest.fn(),
      existsByEmail: jest.fn(),
      create: jest.fn(),
    } as unknown as jest.Mocked<UsersRepository>
    hasher = {
      hash: jest.fn(),
      compare: jest.fn(),
    } as unknown as jest.Mocked<PasswordHasher>
    useCase = new RegisterUseCase(users, hasher)
  })

  it('creates a user and returns a ProfileDto when the email is free', async () => {
    users.existsByEmail.mockResolvedValue(false)
    hasher.hash.mockResolvedValue('hashed-pw')
    const createdAt = new Date('2024-01-01T00:00:00.000Z')
    users.create.mockResolvedValue({
      id: 'u1',
      brandId: 'brandA',
      email: 'a@x.com',
      passwordHash: 'hashed-pw',
      role: 'user',
      createdAt,
      updatedAt: createdAt,
    })

    const result = await useCase.execute('brandA', {
      email: 'a@x.com',
      password: 'password123',
    })

    expect(hasher.hash).toHaveBeenCalledTimes(1)
    expect(hasher.hash).toHaveBeenCalledWith('password123')
    expect(users.create).toHaveBeenCalledTimes(1)
    expect(users.create).toHaveBeenCalledWith('brandA', 'a@x.com', 'hashed-pw')
    expect(result).toEqual({
      id: 'u1',
      email: 'a@x.com',
      brandId: 'brandA',
      role: 'user',
      createdAt,
    })
  })

  it('throws ConflictError and does not hash or save when the email already exists', async () => {
    users.existsByEmail.mockResolvedValue(true)

    await expect(
      useCase.execute('brandA', { email: 'a@x.com', password: 'password123' }),
    ).rejects.toBeInstanceOf(ConflictError)

    expect(hasher.hash).not.toHaveBeenCalled()
    expect(users.create).not.toHaveBeenCalled()
  })
})
