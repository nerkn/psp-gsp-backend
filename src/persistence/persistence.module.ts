import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { TypeOrmModule } from '@nestjs/typeorm'
import { IdempotencyKey } from './entities/idempotency-key.entity'
import { RawEvent } from './entities/raw-event.entity'
import { Session } from './entities/session.entity'
import { User } from './entities/user.entity'

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        host: config.get<string>('DB_HOST'),
        port: config.get<number>('DB_PORT'),
        username: config.get<string>('DB_USER'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_NAME'),
        entities: [User, Session, RawEvent, IdempotencyKey],
        migrations: [],
        synchronize: false,
        logging: false,
      }),
    }),
    TypeOrmModule.forFeature([User, Session, RawEvent, IdempotencyKey]),
  ],
  exports: [TypeOrmModule],
})
export class PersistenceModule {}
