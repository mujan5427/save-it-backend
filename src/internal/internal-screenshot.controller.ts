import {
  Controller,
  Get,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiHeader,
} from '@nestjs/swagger';
import { InternalSecretGuard } from './guards/internal-secret.guard';
import {
  InternalScreenshotService,
  ScreenshotApiResponse,
} from './internal-screenshot.service';

@ApiTags('internal')
@Controller('internal/screenshot')
@UseGuards(InternalSecretGuard)
export class InternalScreenshotController {
  constructor(
    private readonly screenshotService: InternalScreenshotService,
  ) {}

  @Get()
  @ApiOperation({
    summary: '頁面截圖',
    description:
      '傳入 URL，在 server 端用 headless 瀏覽器開啟該 URL，等待畫面載入後截圖，並回傳截圖的 URL（相對路徑，需搭配 API 主機組成完整網址）。需帶 x-internal-secret header。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰',
    required: true,
  })
  @ApiQuery({
    name: 'url',
    description: '要截圖的目標 URL',
    example: 'https://example.com',
    required: true,
  })
  @ApiResponse({
    status: 200,
    description: '成功回傳 screenshotUrl（如 /screenshots/xxx.png）與 loadedUrl（最終載入的 URL）',
  })
  @ApiResponse({ status: 400, description: '缺少 url 參數' })
  @ApiResponse({ status: 403, description: 'Forbidden - x-internal-secret 不存在或錯誤' })
  @ApiResponse({ status: 502, description: '無法開啟頁面或截圖失敗' })
  async screenshot(
    @Query('url') url: string | undefined,
  ): Promise<ScreenshotApiResponse> {
    if (!url || typeof url !== 'string' || url.trim() === '') {
      throw new BadRequestException('query parameter "url" is required');
    }
    return this.screenshotService.capture(url);
  }
}
