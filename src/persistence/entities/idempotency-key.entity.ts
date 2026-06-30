import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm'

export const IDEMPOTENCY_RESOURCE_TYPES = ['raw_event'] as const
export type IdempotencyResourceType =
  (typeof IDEMPOTENCY_RESOURCE_TYPES)[number]

@Entity({ name: 'idempotency_keys' })
@Index('UQ_idempotency_keys_brand_key', ['brandId', 'key'], { unique: true })
export class IdempotencyKey {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ nullable: false })
  key!: string

  @Index()
  @Column({ name: 'brand_id', type: 'varchar', nullable: false })
  brandId!: string

  @Column({ name: 'resource_type', nullable: false })
  resourceType!: string

  @Index()
  @Column({ name: 'resource_id', type: 'uuid', nullable: false })
  resourceId!: string

  @Column({ name: 'payload_hash', type: 'varchar', length: 64, nullable: false })
  payloadHash!: string

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date
}
