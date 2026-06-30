import { Injectable, NestMiddleware } from '@nestjs/common'
import { Request, Response } from 'express'
import { v4 as randomUUID } from 'uuid'

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: () => void): void {
    const header = req.headers['x-correlation-id']
    const id = (typeof header === 'string' && header) || (req as any).id || randomUUID()

    ;(req as any).id = id
    ;(req as any).correlationId = id
    res.setHeader('X-Correlation-Id', id)
    next()
  }
}
