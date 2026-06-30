import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtModule } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { TypeOrmModule } from '@nestjs/typeorm'
import { Session } from '../persistence/entities/session.entity'
import { User } from '../persistence/entities/user.entity'
import { RegisterUseCase } from './application/use-cases/register.use-case'
import { LoginUseCase } from './application/use-cases/login.use-case'
import { JwtStrategy } from './infrastructure/jwt.strategy'
import { PasswordHasher } from './infrastructure/password.hasher'
import { SessionsRepository } from './infrastructure/sessions.repository'
import { UsersRepository } from './infrastructure/users.repository'
import { AuthController } from './presentation/controllers/auth.controller'
import { ProfileController } from './presentation/controllers/profile.controller'
import { JwtAuthGuard } from './presentation/guards/jwt-auth.guard'

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        secret: cfg.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: cfg.get<string>('JWT_EXPIRES_IN') ?? '1h' },
      }),
    }),
    TypeOrmModule.forFeature([User, Session]),
  ],
  providers: [
    UsersRepository,
    SessionsRepository,
    PasswordHasher,
    RegisterUseCase,
    LoginUseCase,
    JwtStrategy,
    JwtAuthGuard,
  ],
  controllers: [AuthController, ProfileController],
  exports: [UsersRepository, SessionsRepository],
})
export class IdentityModule {}
