import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common'
import { STATUS_CODES } from 'http'
import { Logger } from 'nestjs-pino'
import { ErrorEnvelope } from '../dto/error-response.dto'
import { AppError } from '../errors/app-error'

type RawResponse = Record<string, any> | string

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: Logger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp()
    const response = ctx.getResponse<any>()
    const request = ctx.getRequest<any>()
    const correlationId =
      (request?.correlationId as string | undefined) ??
      (request?.id as string | undefined) ??
      ''

    const envelope = this.toEnvelope(exception, correlationId)

    if (envelope.statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error({
        msg: envelope.message,
        code: envelope.code,
        correlationId,
        err: exception instanceof Error ? exception : this.safeStringify(exception),
      })
    } else {
      this.logger.warn({
        msg: envelope.message,
        code: envelope.code,
        correlationId,
      })
    }

    response.status(envelope.statusCode).json(envelope)
  }

  private toEnvelope(exception: unknown, correlationId: string): ErrorEnvelope {
    if (exception instanceof AppError) {
      return this.fromAppError(exception, correlationId)
    }
    if (exception instanceof HttpException) {
      return this.fromHttpException(exception, correlationId)
    }
    return this.toInternal(exception, correlationId)
  }

  private fromAppError(error: AppError, correlationId: string): ErrorEnvelope {
    return {
      statusCode: error.statusCode,
      error: this.reasonPhrase(error.statusCode),
      code: error.code,
      message: error.message,
      correlationId,
      ...(error.details !== undefined ? { details: error.details } : {}),
    }
  }

  private fromHttpException(
    exception: HttpException,
    correlationId: string,
  ): ErrorEnvelope {
    const status = exception.getStatus()
    const res = exception.getResponse() as RawResponse

    if (typeof res === 'string') {
      return {
        statusCode: status,
        error: this.reasonPhrase(status),
        code: this.defaultCode(status),
        message: res,
        correlationId,
      }
    }

    if (res && typeof res === 'object') {
      if (Array.isArray(res.message)) {
        return {
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          error: this.reasonPhrase(HttpStatus.UNPROCESSABLE_ENTITY),
          code: 'VALIDATION',
          message: res.message.map((m: unknown) => String(m)).join('; '),
          correlationId,
        }
      }

      const code =
        typeof res.code === 'string' && res.code.length > 0
          ? res.code
          : this.defaultCode(status)
      const message =
        typeof res.message === 'string'
          ? res.message
          : typeof res.error === 'string'
            ? res.error
            : exception.message
      const error = typeof res.error === 'string' ? res.error : this.reasonPhrase(status)

      return {
        statusCode: status,
        error,
        code,
        message,
        correlationId,
        ...(res.details !== undefined ? { details: res.details } : {}),
      }
    }

    return {
      statusCode: status,
      error: this.reasonPhrase(status),
      code: this.defaultCode(status),
      message: exception.message,
      correlationId,
    }
  }

  private toInternal(exception: unknown, correlationId: string): ErrorEnvelope {
    const details =
      process.env.NODE_ENV !== 'production'
        ? {
            originalMessage:
              exception instanceof Error
                ? exception.message
                : this.safeStringify(exception),
          }
        : undefined

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: this.reasonPhrase(HttpStatus.INTERNAL_SERVER_ERROR),
      code: 'INTERNAL',
      message: 'Internal server error',
      correlationId,
      ...(details !== undefined ? { details } : {}),
    }
  }

  private defaultCode(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'BAD_REQUEST'
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED'
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN'
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND'
      case HttpStatus.CONFLICT:
        return 'CONFLICT'
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return 'VALIDATION'
      default:
        return status >= HttpStatus.INTERNAL_SERVER_ERROR ? 'INTERNAL' : 'ERROR'
    }
  }

  private reasonPhrase(status: number): string {
    return STATUS_CODES[status] ?? 'Error'
  }

  private safeStringify(value: unknown): string {
    try {
      return typeof value === 'string' ? value : JSON.stringify(value)
    } catch {
      return String(value)
    }
  }
}
