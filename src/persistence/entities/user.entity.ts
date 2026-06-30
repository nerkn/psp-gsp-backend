import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

@Entity({ name: 'users' })
@Index('UQ_users_brand_email', ['brandId', 'email'], { unique: true })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'brand_id', type: 'varchar', nullable: false })
  brandId!: string

  @Column({ nullable: false })
  email!: string

  @Column({ name: 'password_hash', nullable: false })
  passwordHash!: string

  @Column({ default: 'user' })
  role!: string

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
