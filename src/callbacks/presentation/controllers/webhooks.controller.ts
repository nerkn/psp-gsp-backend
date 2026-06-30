import {
  Body,
  Controller,
  Headers,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common'
import { ApiBody, ApiHeader, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Request, Response } from 'express'
import { BadRequestError } from '../../../common/errors/errors'
import { ErrorEnvelope } from '../../../common/dto/error-response.dto'
import { CallbackPayloadDto } from '../../application/dto/callback-payload.dto'
import { CallbackResultDto } from '../../application/dto/callback-result.dto'
import { HandleCallbackUseCase } from '../../application/use-cases/handle-callback.use-case'
import { CallbackType } from '../../domain/types'

const SAFE_HEADER_NAMES = ['user-agent', 'content-type', 'idempotency-key', 'x-brand-id']

@ApiTags('webhooks')
@ApiHeader({ name: 'X-Brand-Id', required: true, description: 'Tenant / brand identifier.' })
@ApiHeader({
  name: 'Idempotency-Key',
  required: false,
  description: 'Client-supplied idempotency key. Derived from type:provider:providerEventId when omitted.',
})
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly handleCallback: HandleCallbackUseCase) {}

  @Post('psp/:provider')
  @ApiBody({ type: CallbackPayloadDto })
  @ApiResponse({ status: 201, type: CallbackResultDto, description: 'New event persisted.' })
  @ApiResponse({ status: 200, type: CallbackResultDto, description: 'Idempotent replay.' })
  @ApiResponse({ status: 400, description: 'Missing X-Brand-Id header.', type: ErrorEnvelope })
  @ApiResponse({ status: 422, description: 'Payload failed validation.', type: ErrorEnvelope })
  psp(
    @Param('provider') provider: string,
    @Headers('x-brand-id') brandId: string | undefined,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() payload: CallbackPayloadDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CallbackResultDto> {
    return this.dispatch(
      'psp',
      provider,
      brandId,
      idempotencyKey,
      payload,
      req,
      res,
    )
  }

  @Post('gsp/:provider')
  @ApiBody({ type: CallbackPayloadDto })
  @ApiResponse({ status: 201, type: CallbackResultDto, description: 'New event persisted.' })
  @ApiResponse({ status: 200, type: CallbackResultDto, description: 'Idempotent replay.' })
  @ApiResponse({ status: 400, description: 'Missing X-Brand-Id header.', type: ErrorEnvelope })
  @ApiResponse({ status: 422, description: 'Payload failed validation.', type: ErrorEnvelope })
  gsp(
    @Param('provider') provider: string,
    @Headers('x-brand-id') brandId: string | undefined,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() payload: CallbackPayloadDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CallbackResultDto> {
    return this.dispatch(
      'gsp',
      provider,
      brandId,
      idempotencyKey,
      payload,
      req,
      res,
    )
  }

  private async dispatch(
    type: CallbackType,
    provider: string,
    brandId: string | undefined,
    idempotencyKey: string | undefined,
    payload: CallbackPayloadDto,
    req: Request,
    res: Response,
  ): Promise<CallbackResultDto> {
    const brand = this.requireBrand(brandId)
    const result = await this.handleCallback.execute({
      brandId: brand,
      type,
      provider,
      payload,
      headers: this.sanitizeHeaders(req),
      idempotencyKeyHeader: idempotencyKey,
    })
    res.status(result.replay ? 200 : 201)
    return { id: result.id, replay: result.replay, status: result.status }
  }

  private requireBrand(brandId: string | undefined): string {
    if (!brandId || brandId.trim().length === 0) {
      throw new BadRequestError('X-Brand-Id header required')
    }
    return brandId.trim()
  }

  private sanitizeHeaders(req: Request): Record<string, unknown> {
    const source = req.headers as Record<string, unknown>
    const safe: Record<string, unknown> = {}
    const correlation = (req as { correlationId?: string }).correlationId ?? source['x-correlation-id']
    if (correlation !== undefined) {
      safe['x-correlation-id'] = correlation
    }
    for (const name of SAFE_HEADER_NAMES) {
      if (source[name] !== undefined) {
        safe[name] = source[name]
      }
    }
    return safe
  }
}
