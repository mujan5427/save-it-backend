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
  InternalScrapeService,
  ScrapeBrowserApiResponse,
} from './internal-scrape.service';

@ApiTags('internal')
@Controller('internal/scrape-browser')
@UseGuards(InternalSecretGuard)
export class InternalScrapeBrowserController {
  constructor(private readonly scrapeService: InternalScrapeService) {}

  @Get()
  @ApiOperation({
    summary: '使用瀏覽器渲染後爬取頁面 meta / title / canonical 並截圖',
    description:
      '透過 Crawlee 的 Puppeteer 在 headless browser 中載入目標 URL（含 JS / 靜態資源），在 network idle 後擷取渲染後的 HTML 再解析，並拍攝截圖存至 storage，回傳 { status, statusCode, data, screenshotUrl }。data 含 lang、title、description、url、publisher、image；screenshotUrl 為截圖路徑（如 /screenshots/xxx.png）。需帶 x-internal-secret header。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰',
    required: true,
  })
  @ApiQuery({
    name: 'url',
    description:
      '要爬取的目標 URL（會在 headless browser 中載入並等待 network idle 後再抓取）',
    example: 'https://example.com',
    required: true,
  })
  @ApiResponse({
    status: 200,
    description:
      '回傳 HTTP 200；body 含 status、statusCode、data（與 /internal/scrape 相同結構）、screenshotUrl（截圖存取路徑，可供前端顯示）。',
  })
  @ApiResponse({ status: 400, description: '缺少 url 參數' })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - x-internal-secret 不存在或錯誤',
  })
  @ApiResponse({ status: 502, description: '瀏覽器載入或解析失敗' })
  async scrapeWithBrowser(
    @Query('url') url: string | undefined,
  ): Promise<ScrapeBrowserApiResponse> {
    if (!url || typeof url !== 'string' || url.trim() === '') {
      throw new BadRequestException('query parameter "url" is required');
    }
    return this.scrapeService.scrapeWithBrowser(url);
  }
}

