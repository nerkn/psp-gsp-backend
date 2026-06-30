import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsNotEmpty,
  IsNumber,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
} from 'class-validator'

export class CallbackPayloadDto {
  @ApiProperty({
    example: 'evt_1',
    description:
      'Provider-native event id. Canonical normalized webhook contract all providers must map to.',
  })
  @IsString()
  @IsNotEmpty()
  providerEventId!: string

  @ApiProperty({ example: 100, description: 'Amount in the smallest representable unit or face value (provider-defined).' })
  @IsNumber()
  amount!: number

  @ApiProperty({ example: 'USD', minLength: 3, maxLength: 3, description: 'ISO 4217 currency code.' })
  @IsString()
  @Length(3, 3)
  currency!: string

  @ApiPropertyOptional({ example: 'ref_123', description: 'Optional merchant/order reference.' })
  @IsOptional()
  @IsString()
  reference?: string

  @ApiPropertyOptional({
    example: '2024-01-01T00:00:00.000Z',
    description: 'Optional ISO 8601 timestamp of when the event occurred at the provider.',
  })
  @IsOptional()
  @IsISO8601()
  occurredAt?: string
}
