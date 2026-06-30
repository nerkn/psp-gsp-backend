import { INestApplication, ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { Logger } from 'nestjs-pino'
import { DataSource } from 'typeorm'
import request from 'supertest'
import { AppModule } from '../../src/app.module'
import { GlobalExceptionFilter } from '../../src/common/filters/global-exception.filter'

export function setTestEnv(): void {
  process.env.DB_PORT = '5433'
  process.env.DB_NAME = 'hireband_test'
}

export async function createTestApp(): Promise<INestApplication> {
  setTestEnv()
  const app = await NestFactory.create(AppModule, { bufferLogs: true })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  app.useLogger(app.get(Logger))
  app.useGlobalFilters(new GlobalExceptionFilter(app.get(Logger)))
  await app.init()
  return app
}

export async function truncateAll(app: INestApplication): Promise<void> {
  const dataSource = app.get(DataSource)
  await dataSource.query(
    'TRUNCATE TABLE idempotency_keys, raw_events, sessions, users RESTART IDENTITY CASCADE',
  )
}

export async function registerAndLogin(
  app: INestApplication,
  brand: string,
  email: string,
  password: string,
): Promise<{ accessToken: string }> {
  const server = app.getHttpServer()
  await request(server)
    .post('/api/auth/register')
    .set('x-brand-id', brand)
    .send({ email, password })
    .expect(201)
  const res = await request(server)
    .post('/api/auth/login')
    .set('x-brand-id', brand)
    .send({ email, password })
    .expect(200)
  return { accessToken: res.body.accessToken as string }
}
