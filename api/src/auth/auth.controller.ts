import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { Public } from '../common/decorators/public.decorator.js';
import {
  googleLoginSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  type GoogleLoginDto,
  type LoginDto,
  type RefreshDto,
  type RegisterDto,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';

/** Credential endpoints: stricter per-IP limit than the global default. */
const CREDENTIAL_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

/**
 * Refresh tokens are long random values, so guessing them is not the risk it is
 * for passwords. The higher limit leaves room for many devices behind one IP.
 */
const REFRESH_THROTTLE = { default: { limit: 60, ttl: 60_000 } };

@ApiTags('auth')
@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Throttle(CREDENTIAL_THROTTLE)
  @Post('register')
  register(
    @Body({ schema: registerSchema }) dto: RegisterDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.auth.register(dto, userAgent);
  }

  @Throttle(CREDENTIAL_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(
    @Body({ schema: loginSchema }) dto: LoginDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.auth.login(dto, userAgent);
  }

  /** Exchanges a Google ID token (obtained on-device via OAuth2 + PKCE) for API tokens. */
  @Throttle(CREDENTIAL_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @Post('google')
  google(
    @Body({ schema: googleLoginSchema }) dto: GoogleLoginDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.auth.loginWithGoogle(dto.idToken, userAgent);
  }

  @Throttle(REFRESH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(
    @Body({ schema: refreshSchema }) dto: RefreshDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.auth.refresh(dto.refreshToken, userAgent);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  async logout(@Body({ schema: refreshSchema }) dto: RefreshDto) {
    await this.auth.logout(dto.refreshToken);
  }
}
