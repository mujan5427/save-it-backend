import { ApiProperty } from '@nestjs/swagger';
import { IsUrl, IsUUID } from 'class-validator';

export class CrawlMetaDto {
  @ApiProperty({
    description: '要更新 OG 的 urls 表 ID（url_id）',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID('4', { message: '請提供有效的 url ID（UUID v4）' })
  id: string;

  @ApiProperty({
    description: '要爬取 meta 的網址',
    example: 'https://example.com',
  })
  @IsUrl({}, { message: '請提供有效的 URL' })
  url: string;
}
