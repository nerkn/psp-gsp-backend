import { ApiProperty } from '@nestjs/swagger'
import { User } from '../../../persistence/entities/user.entity'

export class ProfileDto {
  @ApiProperty({ example: 'a3f2c9b1-7e2d-4c6a-9b1f-0d8e7c6b5a4f' })
  id!: string

  @ApiProperty({ example: 'a@x.com' })
  email!: string

  @ApiProperty({ example: 'brandA' })
  brandId!: string

  @ApiProperty({ example: 'user' })
  role!: string

  @ApiProperty({ example: '2024-01-01T00:00:00.000Z' })
  createdAt!: Date
}

export function toProfile(user: User): ProfileDto {
  return {
    id: user.id,
    email: user.email,
    brandId: user.brandId,
    role: user.role,
    createdAt: user.createdAt,
  }
}
