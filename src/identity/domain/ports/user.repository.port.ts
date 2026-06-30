import { User } from '../../../persistence/entities/user.entity'

export interface UserRepositoryPort {
  findById(brandId: string, id: string): Promise<User | null>
  findByEmail(brandId: string, email: string): Promise<User | null>
  create(
    brandId: string,
    email: string,
    passwordHash: string,
    role?: string,
  ): Promise<User>
  existsByEmail(brandId: string, email: string): Promise<boolean>
}
