import { ApiProperty } from '@nestjs/swagger'
import { IsEmail, IsNotEmpty } from 'class-validator'

export class LoginDto {
  @ApiProperty({ example: 'a@x.com' })
  @IsEmail()
  email!: string

  @ApiProperty({ example: 'password123' })
  @IsNotEmpty()
  password!: string
}
