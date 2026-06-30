import { ApiProperty } from '@nestjs/swagger'
import {
  RAW_EVENT_STATUSES,
  RawEventStatus,
} from '../../../persistence/entities/raw-event.entity'

export class CallbackResultDto {
  @ApiProperty({ example: 'a3f2c9b1-7e2d-4c6a-9b1f-0d8e7c6b5a4f', description: 'Id of the persisted raw_event.' })
  id!: string

  @ApiProperty({
    example: false,
    description: 'true when this request mapped to an already-persisted event (idempotent replay).',
  })
  replay!: boolean

  @ApiProperty({
    enum: RAW_EVENT_STATUSES,
    example: 'processed',
    description: 'Final status of the raw_event after best-effort ledger handoff.',
  })
  status!: RawEventStatus
}
