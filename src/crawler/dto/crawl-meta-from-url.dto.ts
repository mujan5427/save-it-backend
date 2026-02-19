import { ApiProperty } from '@nestjs/swagger';
import { IsUrl } from 'class-validator';

export class CrawlMetaFromUrlDto {
  @ApiProperty({
    description: '要爬取 meta 與 title 的網址',
    example: 'https://example.com',
  })
  @IsUrl({}, { message: '請提供有效的 URL' })
  url: string;
}
