import { Injectable } from '@nestjs/common'
import { ConflictError } from '../../../common/errors/errors'
import { toProfile, ProfileDto } from '../dto/profile.dto'
import { RegisterDto } from '../dto/register.dto'
import { PasswordHasher } from '../../infrastructure/password.hasher'
import { UsersRepository } from '../../infrastructure/users.repository'

@Injectable()
export class RegisterUseCase {
  constructor(
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async execute(brandId: string, dto: RegisterDto): Promise<ProfileDto> {
    const exists = await this.users.existsByEmail(brandId, dto.email)
    if (exists) {
      throw new ConflictError('Email already registered')
    }
    const passwordHash = await this.hasher.hash(dto.password)
    const user = await this.users.create(brandId, dto.email, passwordHash)
    return toProfile(user)
  }
}
