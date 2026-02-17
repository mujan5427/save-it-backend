import { Body, Controller, Post } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { CrawlerService } from './crawler.service';
import { CrawlMetaDto } from './dto/crawl-meta.dto';

@ApiTags('crawler')
@Controller('crawler')
export class CrawlerController {
  constructor(private readonly crawlerService: CrawlerService) {}

  @Post('meta')
  @ApiOperation({
    summary: '爬取指定 URL 的 meta 元素',
    description:
      '使用 Crawlee 的 PlaywrightCrawler（headless browser）爬取給定網址；會跟隨 HTTP 與 client-side 導頁到最終目的地後再抓取。回傳所有 meta 的 name、property、content、httpEquiv、charset 等屬性，以及實際抓取的最終 URL（finalUrl）。',
  })
  @ApiBody({
    type: CrawlMetaDto,
    examples: {
      default: {
        summary: '請求範例',
        value: { url: 'https://example.com' },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: '成功回傳該頁面所有 meta 元素',
    schema: {
      example: {
        url: 'https://example.com',
        finalUrl: 'https://example.com',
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
  async crawlMeta(@Body() dto: CrawlMetaDto) {
    return this.crawlerService.crawlMetaFromUrl(dto.url);
  }
}
