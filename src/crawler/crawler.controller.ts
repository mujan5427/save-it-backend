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
    summary: '爬取指定 URL 的 meta 與 title',
    description:
      '使用 Crawlee 的 PlaywrightCrawler 爬取給定網址；會跟隨導頁到最終目的地。若頁面存在 <link rel="canonical" href="..."> 則會再前往該 URL 的最終頁後才截取。回傳 finalUrl、title、以及所有 meta 元素。',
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
  async crawlMeta(@Body() dto: CrawlMetaDto) {
    return this.crawlerService.crawlMetaFromUrl(dto.url);
  }
}
