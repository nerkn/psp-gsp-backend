import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { LoggerModule } from 'nestjs-pino'
import { v4 as randomUUID } from 'uuid'
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware'
import { CallbacksModule } from './callbacks/callbacks.module'
import { HealthModule } from './common/health/health.module'
import { IdentityModule } from './identity/identity.module'
import { PersistenceModule } from './persistence/persistence.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggerModule.forRoot({
      pinoHttp: {
        genReqId: (req: any) => req.headers['x-correlation-id'] || randomUUID(),
        customProps: (req: any) => ({
          correlation_id: (req as any).correlationId ?? (req as any).id,
        }),
        customSuccessMessage: (req: any, res: any) =>
          `${req.method} ${req.url} -> ${res.statusCode}`,
        customLogLevel: (_req: any, res: any) =>
          res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
        transport:
          process.env.NODE_ENV !== 'production'
            ? { target: 'pino-pretty', options: { colorize: true } }
            : undefined,
      },
    }),
    HealthModule,
    PersistenceModule,
    IdentityModule,
    CallbacksModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*')
  }
}
