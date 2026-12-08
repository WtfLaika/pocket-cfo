import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { updateProfileSchema, type UpdateProfileDto } from './users.schemas.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller('me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  getProfile(@CurrentUser('id') userId: string) {
    return this.users.getProfile(userId);
  }

  @ApiConflictResponse({
    description: 'The currency cannot change once financial data exists',
  })
  @Patch()
  updateProfile(
    @CurrentUser('id') userId: string,
    @Body({ schema: updateProfileSchema }) dto: UpdateProfileDto,
  ) {
    return this.users.updateProfile(userId, dto);
  }
}
