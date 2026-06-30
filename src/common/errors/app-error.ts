export abstract class AppError extends Error {
  readonly statusCode: number
  readonly code: string
  readonly details?: any

  constructor(message: string, statusCode: number, code: string, details?: any) {
    super(message)
    this.name = this.constructor.name
    this.statusCode = statusCode
    this.code = code
    if (details !== undefined) {
      this.details = details
    }
    Object.setPrototypeOf(this, new.target.prototype)
  }
}
