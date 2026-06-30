import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common'
import { ApiBody, ApiHeader, ApiResponse, ApiTags } from '@nestjs/swagger'
import { BadRequestError } from '../../../common/errors/errors'
import { ErrorEnvelope } from '../../../common/dto/error-response.dto'
import { AuthResponseDto } from '../../application/dto/auth-response.dto'
import { LoginDto } from '../../application/dto/login.dto'
import { ProfileDto } from '../../application/dto/profile.dto'
import { RegisterDto } from '../../application/dto/register.dto'
import { LoginUseCase } from '../../application/use-cases/login.use-case'
import { RegisterUseCase } from '../../application/use-cases/register.use-case'

@ApiTags('auth')
@ApiHeader({ name: 'X-Brand-Id', required: true, description: 'Tenant identifier' })
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registerUseCase: RegisterUseCase,
    private readonly loginUseCase: LoginUseCase,
  ) {}

  @Post('register')
  @HttpCode(201)
  @ApiBody({ type: RegisterDto })
  @ApiResponse({ status: 201, type: ProfileDto })
  @ApiResponse({ status: 400, description: 'Missing X-Brand-Id header', type: ErrorEnvelope })
  @ApiResponse({ status: 409, description: 'CONFLICT duplicate email', type: ErrorEnvelope })
  @ApiResponse({ status: 422, description: 'VALIDATION', type: ErrorEnvelope })
  register(
    @Headers('x-brand-id') brandId: string | undefined,
    @Body() dto: RegisterDto,
  ): Promise<ProfileDto> {
    return this.registerUseCase.execute(this.requireBrand(brandId), dto)
  }

  @Post('login')
  @HttpCode(200)
  @ApiBody({ type: LoginDto })
  @ApiResponse({ status: 200, type: AuthResponseDto })
  @ApiResponse({ status: 400, description: 'Missing X-Brand-Id header', type: ErrorEnvelope })
  @ApiResponse({ status: 401, description: 'Invalid credentials', type: ErrorEnvelope })
  @ApiResponse({ status: 422, description: 'VALIDATION', type: ErrorEnvelope })
  login(
    @Headers('x-brand-id') brandId: string | undefined,
    @Body() dto: LoginDto,
  ): Promise<AuthResponseDto> {
    return this.loginUseCase.execute(this.requireBrand(brandId), dto)
  }

  private requireBrand(brandId: string | undefined): string {
    if (!brandId || brandId.trim().length === 0) {
      throw new BadRequestError('X-Brand-Id header required')
    }
    return brandId.trim()
  }
}
