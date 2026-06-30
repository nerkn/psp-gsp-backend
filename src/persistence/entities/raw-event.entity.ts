import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm'

export const RAW_EVENT_TYPES = ['psp', 'gsp'] as const
export type RawEventType = (typeof RAW_EVENT_TYPES)[number]

export const RAW_EVENT_STATUSES = [
  'received',
  'processing',
  'processed',
  'failed',
] as const
export type RawEventStatus = (typeof RAW_EVENT_STATUSES)[number]

@Entity({ name: 'raw_events' })
@Index(
  'UQ_raw_events_brand_type_provider_provider_event_id',
  ['brandId', 'type', 'provider', 'providerEventId'],
  { unique: true },
)
export class RawEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Index()
  @Column({ name: 'brand_id', type: 'varchar', nullable: false })
  brandId!: string

  @Index()
  @Column({ type: 'enum', enum: RAW_EVENT_TYPES, nullable: false })
  type!: RawEventType

  @Column({ nullable: false })
  provider!: string

  @Column({ name: 'provider_event_id', type: 'varchar', nullable: true })
  providerEventId!: string | null

  @Column({ type: 'jsonb', nullable: false })
  payload!: Record<string, unknown>

  @Column({ type: 'jsonb', nullable: false })
  headers!: Record<string, unknown>

  @Column({ name: 'payload_hash', type: 'varchar', length: 64, nullable: false })
  payloadHash!: string

  @Column({
    type: 'enum',
    enum: RAW_EVENT_STATUSES,
    default: 'received',
  })
  status!: RawEventStatus

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date
}
