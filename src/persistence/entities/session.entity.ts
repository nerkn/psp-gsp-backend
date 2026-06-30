import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm'
import { User } from './user.entity'

@Entity({ name: 'sessions' })
export class Session {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Index()
  @Column({ name: 'user_id', type: 'uuid', nullable: false })
  userId!: string

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User

  @Index()
  @Column({ name: 'brand_id', type: 'varchar', nullable: false })
  brandId!: string

  @Index()
  @Column({ nullable: false })
  jti!: string

  @CreateDateColumn({ name: 'issued_at', type: 'timestamptz' })
  issuedAt!: Date

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: false })
  expiresAt!: Date

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null
}
