import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { User } from '../../persistence/entities/user.entity'
import { UserRepositoryPort } from '../domain/ports/user.repository.port'

@Injectable()
export class UsersRepository implements UserRepositoryPort {
  constructor(
    @InjectRepository(User) private readonly repo: Repository<User>,
  ) {}

  findById(brandId: string, id: string): Promise<User | null> {
    return this.repo.findOne({ where: { brandId, id } })
  }

  findByEmail(brandId: string, email: string): Promise<User | null> {
    return this.repo.findOne({ where: { brandId, email } })
  }

  existsByEmail(brandId: string, email: string): Promise<boolean> {
    return this.repo.exists({ where: { brandId, email } })
  }

  async create(
    brandId: string,
    email: string,
    passwordHash: string,
    role = 'user',
  ): Promise<User> {
    const user = new User()
    user.brandId = brandId
    user.email = email
    user.passwordHash = passwordHash
    user.role = role
    return this.repo.save(user)
  }
}
