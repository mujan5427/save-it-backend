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
  InternalDownloadImageService,
  DownloadImageApiResponse,
} from './internal-download-image.service';

@ApiTags('internal')
@Controller('internal/download-image')
@UseGuards(InternalSecretGuard)
export class InternalDownloadImageController {
  constructor(
    private readonly downloadImageService: InternalDownloadImageService,
  ) {}

  @Get()
  @ApiOperation({
    summary: '下載圖片至 R2',
    description:
      '傳入圖片 URL，使用 Puppeteer 請求該 URL 並將回應內容上傳至 Cloudflare R2，回傳 R2 物件 key（可供之後取回）。需帶 x-internal-secret header。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰',
    required: true,
  })
  @ApiQuery({
    name: 'url',
    description: '要下載的圖片 URL',
    example: 'https://example.com/photo.png',
    required: true,
  })
  @ApiResponse({
    status: 200,
    description: '成功回傳 key（R2 物件 key，如 images/xxx.png）',
  })
  @ApiResponse({ status: 400, description: '缺少 url 參數' })
  @ApiResponse({ status: 403, description: 'Forbidden - x-internal-secret 不存在或錯誤' })
  @ApiResponse({ status: 502, description: '無法下載圖片或 R2 上傳失敗' })
  async downloadImage(
    @Query('url') url: string | undefined,
  ): Promise<DownloadImageApiResponse> {
    if (!url || typeof url !== 'string' || url.trim() === '') {
      throw new BadRequestException('query parameter "url" is required');
    }
    return this.downloadImageService.download(url);
  }
}
