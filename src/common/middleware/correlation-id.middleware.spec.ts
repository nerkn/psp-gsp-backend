import { CorrelationIdMiddleware } from './correlation-id.middleware'

describe('CorrelationIdMiddleware', () => {
  let middleware: CorrelationIdMiddleware

  beforeEach(() => {
    middleware = new CorrelationIdMiddleware()
  })

  it('generates an id when no header is present and echoes it on the request', () => {
    const headers: Record<string, string | string[]> = {}
    const setHeader = jest.fn()
    const req: any = { headers }
    const res: any = { setHeader }
    const next = jest.fn()

    middleware.use(req, res, next)

    expect(next).toHaveBeenCalledTimes(1)
    expect(setHeader).toHaveBeenCalledTimes(1)
    expect(setHeader).toHaveBeenCalledWith('X-Correlation-Id', expect.any(String))

    expect(typeof req.id).toBe('string')
    expect(req.id.length).toBeGreaterThan(0)
    expect(req.correlationId).toBe(req.id)

    const echoed = setHeader.mock.calls[0][1]
    expect(echoed).toBe(req.id)
    expect(echoed).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  })

  it('reuses the x-correlation-id header value when it is provided', () => {
    const headers = { 'x-correlation-id': 'abc-123' }
    const setHeader = jest.fn()
    const req: any = { headers }
    const res: any = { setHeader }
    const next = jest.fn()

    middleware.use(req, res, next)

    expect(next).toHaveBeenCalledTimes(1)
    expect(setHeader).toHaveBeenCalledWith('X-Correlation-Id', 'abc-123')
    expect(req.id).toBe('abc-123')
    expect(req.correlationId).toBe('abc-123')
  })
})
