import {
  Controller,
  Get,
  Query,
  UseGuards,
  BadRequestException,
  HttpException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiHeader,
} from '@nestjs/swagger';
import { InternalSecretGuard } from './guards/internal-secret.guard';

const MICROLINK_API = 'https://api.microlink.io';

@ApiTags('internal')
@Controller('internal/microlink')
@UseGuards(InternalSecretGuard)
export class InternalMicrolinkController {
  @Get()
  @ApiOperation({
    summary: '轉發 Microlink API',
    description:
      '將請求轉發至 https://api.microlink.io，取得目標 URL 的 metadata。需帶 x-internal-secret header。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰',
    required: true,
  })
  @ApiQuery({
    name: 'url',
    description: '要取得 metadata 的目標 URL（需含 protocol）',
    example: 'https://github.com/microlinkhq',
    required: true,
  })
  @ApiResponse({ status: 200, description: 'Microlink API 回傳的 JSON' })
  @ApiResponse({ status: 400, description: '缺少 url 參數' })
  @ApiResponse({ status: 403, description: 'Forbidden - x-internal-secret 不存在或錯誤' })
  @ApiResponse({ status: 429, description: 'Microlink API rate limit' })
  async proxy(
    @Query('url') url: string | undefined,
  ): Promise<Record<string, unknown>> {
    if (!url || typeof url !== 'string' || url.trim() === '') {
      throw new BadRequestException('query parameter "url" is required');
    }
    const target = `${MICROLINK_API}?url=${encodeURIComponent(url.trim())}`;
    const res = await fetch(target);
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      throw new HttpException(data, res.status);
    }
    return data;
  }
}
