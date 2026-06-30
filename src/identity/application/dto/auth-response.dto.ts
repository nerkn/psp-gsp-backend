import { ApiProperty } from '@nestjs/swagger'

export class AuthResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  accessToken!: string

  @ApiProperty({ example: 'bearer' })
  tokenType!: 'bearer'

  @ApiProperty({ example: 3600 })
  expiresIn!: number
}
