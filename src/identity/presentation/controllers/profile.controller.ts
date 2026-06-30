import { Controller, Get, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger'
import { CurrentUser } from '../../../common/decorators/current-user.decorator'
import { ErrorEnvelope } from '../../../common/dto/error-response.dto'
import { NotFoundError } from '../../../common/errors/errors'
import { ProfileDto } from '../../application/dto/profile.dto'
import { AuthenticatedUser } from '../../infrastructure/jwt.strategy'
import { UsersRepository } from '../../infrastructure/users.repository'
import { JwtAuthGuard } from '../guards/jwt-auth.guard'

@ApiTags('profile')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('profile')
export class ProfileController {
  constructor(private readonly users: UsersRepository) {}

  @Get('me')
  @ApiResponse({ status: 200, type: ProfileDto })
  @ApiResponse({ status: 401, description: 'Unauthorized', type: ErrorEnvelope })
  async me(@CurrentUser() user: AuthenticatedUser): Promise<ProfileDto> {
    const found = await this.users.findById(user.brandId, user.id)
    if (!found) {
      throw new NotFoundError('User not found')
    }
    return {
      id: found.id,
      email: found.email,
      brandId: found.brandId,
      role: found.role,
      createdAt: found.createdAt,
    }
  }
}
