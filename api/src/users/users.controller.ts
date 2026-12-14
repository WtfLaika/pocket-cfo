import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { CREDENTIAL_THROTTLE } from '../common/throttle.js';
import {
  deleteAccountSchema,
  updateProfileSchema,
  type DeleteAccountDto,
  type UpdateProfileDto,
} from './users.schemas.js';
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

  /** Ends every session, on every device. The caller has to sign in again too. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('sessions')
  signOutEverywhere(@CurrentUser('id') userId: string) {
    return this.users.signOutEverywhere(userId);
  }

  @ApiForbiddenResponse({
    description: 'The password or Google token does not confirm this account',
  })
  // The password is guessable by whoever holds a stolen access token.
  @Throttle(CREDENTIAL_THROTTLE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete()
  deleteAccount(
    @CurrentUser('id') userId: string,
    @Body({ schema: deleteAccountSchema }) dto: DeleteAccountDto,
  ) {
    return this.users.deleteAccount(userId, dto);
  }
}
