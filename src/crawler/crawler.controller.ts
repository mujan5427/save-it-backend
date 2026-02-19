import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiHeader,
} from '@nestjs/swagger';
import { CrawlerService } from './crawler.service';
import { CrawlMetaDto } from './dto/crawl-meta.dto';
import { CrawlMetaFromUrlDto } from './dto/crawl-meta-from-url.dto';
import { InternalSecretGuard } from '../internal/guards/internal-secret.guard';

@ApiTags('crawler')
@Controller('crawler')
@UseGuards(InternalSecretGuard)
export class CrawlerController {
  constructor(private readonly crawlerService: CrawlerService) {}

  @Post('meta')
  @ApiOperation({
    summary: '爬取指定 URL 的 meta 與 title',
    description:
      '使用 Crawlee 的 PlaywrightCrawler 爬取給定網址；會跟隨導頁到最終目的地。若頁面存在 <link rel="canonical" href="..."> 則會再前往該 URL 的最終頁後才截取。回傳 finalUrl、title、以及所有 meta 元素。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰，與環境變數 INTERNAL_SECRET 一致',
    required: true,
  })
  @ApiBody({
    type: CrawlMetaDto,
    examples: {
      default: {
        summary: '請求範例',
        value: {
          id: '550e8400-e29b-41d4-a716-446655440000',
          url: 'https://example.com',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description:
      '成功爬取並回傳該頁面的 title 與 meta，同時更新對應書籤的 OG 欄位（title、cover_photo_url、og_status）。',
    schema: {
      example: {
        id: '550e8400-e29b-41d4-a716-446655440000',
        url: 'https://example.com',
        finalUrl: 'https://example.com',
        title: 'Example Domain',
        meta: [
          { name: 'description', content: 'Example description' },
          { property: 'og:title', content: 'Example Title' },
          { charset: 'UTF-8' },
        ],
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: '請求參數錯誤（無效 URL 或書籤 ID）',
  })
  async crawlMeta(@Body() dto: CrawlMetaDto) {
    return this.crawlerService.crawlMetaFromUrl(dto.url, dto.id);
  }

  @Post('meta-from-url')
  @ApiOperation({
    summary: '爬取指定 URL 最終頁的 meta 與 title（僅回傳，不更新書籤）',
    description:
      '跟隨導頁到最終 URL；若頁面存在 canonical 且目前網址不是 canonical，會先前往 canonical URL 再擷取。回傳 finalUrl（有 canonical 時為 canonical URL）、title、以及所有 meta 元素。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰，與環境變數 INTERNAL_SECRET 一致',
    required: true,
  })
  @ApiBody({
    type: CrawlMetaFromUrlDto,
    examples: {
      default: {
        summary: '請求範例',
        value: { url: 'https://example.com' },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: '成功爬取，回傳最終目的地 URL、title 與所有 meta。',
    schema: {
      example: {
        finalUrl: 'https://example.com/canonical-page',
        title: 'Example Domain',
        meta: [
          { name: 'description', content: 'Example description' },
          { property: 'og:title', content: 'Example Title' },
          { charset: 'UTF-8' },
        ],
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: '請求參數錯誤（無效 URL）',
  })
  async crawlMetaFromUrlOnly(@Body() dto: CrawlMetaFromUrlDto) {
    return this.crawlerService.crawlMetaFromUrlOnly(dto.url);
  }

  @Post('meta-via-microlink')
  @ApiOperation({
    summary: '透過 Microlink API 取得指定 URL 的結構化資料（含 OG）',
    description:
      '呼叫 Microlink API 取得目標 URL 的結構化資料，包含 title、description、image、logo、publisher 等（含 OG 資料）。可選設環境變數 MICROLINK_API_KEY 以使用付費額度。文件：https://microlink.io/docs/api/getting-started/overview',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰，與環境變數 INTERNAL_SECRET 一致',
    required: true,
  })
  @ApiBody({
    type: CrawlMetaFromUrlDto,
    examples: {
      default: {
        summary: '請求範例',
        value: { url: 'https://github.com/microlinkhq' },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: '成功，回傳 Microlink API 的完整回應（status、data 等）。',
    schema: {
      example: {
        status: 'success',
        data: {
          title: 'microlink.io',
          description: 'Turn websites into data.',
          url: 'https://github.com/microlinkhq',
          image: { url: 'https://...', width: 280, height: 280 },
          logo: { url: 'https://...', width: 128, height: 128 },
          publisher: 'GitHub',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: '請求參數錯誤（無效 URL）',
  })
  async crawlMetaViaMicrolink(@Body() dto: CrawlMetaFromUrlDto) {
    return this.crawlerService.fetchStructuredDataViaMicrolink(dto.url);
  }
}
