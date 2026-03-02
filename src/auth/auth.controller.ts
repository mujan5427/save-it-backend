import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { AuthService, SessionResponse } from './auth.service';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { SessionDto } from './dto/session.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '用 refresh token 換取新 session',
    description:
      '傳入 Supabase 的 refresh_token，向 Supabase Auth 換取新的 access_token 與 refresh_token。不需 Bearer token。',
  })
  @ApiBody({ type: RefreshTokenDto })
  @ApiResponse({
    status: 200,
    description: '成功取得新 session',
    schema: {
      type: 'object',
      properties: {
        access_token: { type: 'string', description: 'JWT access token' },
        refresh_token: { type: 'string', description: '新 refresh token' },
        expires_at: { type: 'number', nullable: true },
        expires_in: { type: 'number', nullable: true },
        token_type: { type: 'string', example: 'bearer' },
        user: {
          type: 'object',
          properties: { id: { type: 'string' }, email: { type: 'string' } },
        },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'refresh_token 無效或過期' })
  async refresh(@Body() dto: RefreshTokenDto): Promise<SessionResponse> {
    return this.authService.refreshSession(dto.refresh_token);
  }

  @Post('session')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '以 email/密碼取得 session（發行 token）',
    description:
      '使用 Supabase Auth signInWithPassword 取得 access_token 與 refresh_token。不需 Bearer token。',
  })
  @ApiBody({ type: SessionDto })
  @ApiResponse({
    status: 200,
    description: '登入成功，回傳 session',
    schema: {
      type: 'object',
      properties: {
        access_token: { type: 'string', description: 'JWT access token' },
        refresh_token: { type: 'string', description: 'refresh token' },
        expires_at: { type: 'number', nullable: true },
        expires_in: { type: 'number', nullable: true },
        token_type: { type: 'string', example: 'bearer' },
        user: {
          type: 'object',
          properties: { id: { type: 'string' }, email: { type: 'string' } },
        },
      },
    },
  })
  @ApiResponse({ status: 401, description: '帳號或密碼錯誤' })
  async session(@Body() dto: SessionDto): Promise<SessionResponse> {
    return this.authService.signInWithPassword(dto.email, dto.password);
  }
}
