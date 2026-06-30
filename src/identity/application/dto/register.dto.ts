import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, MaxLength, MinLength } from 'class-validator'

export class RegisterDto {
  @ApiProperty({ example: 'a@x.com' })
  @IsEmail()
  email!: string

  @ApiProperty({ example: 'password123', minLength: 8, maxLength: 72 })
  @MinLength(8)
  @MaxLength(72)
  password!: string
}
