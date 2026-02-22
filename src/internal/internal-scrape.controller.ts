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
import { InternalScrapeService, ScrapeResult } from './internal-scrape.service';

@ApiTags('internal')
@Controller('internal/scrape')
@UseGuards(InternalSecretGuard)
export class InternalScrapeController {
  constructor(private readonly scrapeService: InternalScrapeService) {}

  @Get()
  @ApiOperation({
    summary: '爬取頁面 meta / title / canonical',
    description:
      '以 fetch 追隨導向至最終 URL 後，抓取該頁的 title、所有 meta 元素，以及 rel="canonical" 的 link 的 href。需帶 x-internal-secret header。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰',
    required: true,
  })
  @ApiQuery({
    name: 'url',
    description: '要爬取的目標 URL（會跟隨導向至最終頁再抓取）',
    example: 'https://example.com',
    required: true,
  })
  @ApiResponse({ status: 200, description: 'ScrapeResult: finalUrl, title, meta[], canonical' })
  @ApiResponse({ status: 400, description: '缺少 url 參數' })
  @ApiResponse({ status: 403, description: 'Forbidden - x-internal-secret 不存在或錯誤' })
  @ApiResponse({ status: 502, description: '無法連線或目標回傳錯誤' })
  async scrape(
    @Query('url') url: string | undefined,
  ): Promise<ScrapeResult> {
    if (!url || typeof url !== 'string' || url.trim() === '') {
      throw new BadRequestException('query parameter "url" is required');
    }
    return this.scrapeService.scrape(url);
  }
}
