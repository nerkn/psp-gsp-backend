import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsNumber, IsOptional, IsString } from 'class-validator'

export class ErrorEnvelope {
  @ApiProperty({ example: 409, type: Number })
  @IsNumber()
  statusCode!: number

  @ApiProperty({ example: 'Conflict', description: 'HTTP reason phrase' })
  @IsString()
  error!: string

  @ApiProperty({
    example: 'CONFLICT',
    description: 'Stable machine-readable error code',
  })
  @IsString()
  code!: string

  @ApiProperty({ example: 'Email already in use' })
  @IsString()
  message!: string

  @ApiProperty({ example: 'a3f2c9b1-7e2d-4c6a-9b1f-0d8e7c6b5a4f' })
  @IsString()
  correlationId!: string

  @ApiPropertyOptional({ example: { field: 'email' }, nullable: true })
  @IsOptional()
  details?: any
}
