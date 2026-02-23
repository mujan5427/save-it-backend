import { IsString, IsOptional, IsIn, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateUrlOgDto {
  @ApiProperty({
    description: 'urls 表 ID（url_id）',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @IsUUID()
  id: string;

  @ApiProperty({
    description: 'canonical URL（抓取結果）',
    required: false,
  })
  @IsString()
  @IsOptional()
  canonical_url?: string;

  @ApiProperty({
    description: 'OG 標題',
    example: 'Example Page Title',
    required: false,
  })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiProperty({
    description: 'OG 描述',
    required: false,
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    description: 'OG 封面圖片 URL',
    example: 'https://example.com/og-image.jpg',
    required: false,
  })
  @IsString()
  @IsOptional()
  cover_photo_url?: string;

  @ApiProperty({
    description: '縮圖 URL（如 R2 key 或 CDN 網址）',
    example: 'https://example.com/thumb.jpg',
    required: false,
  })
  @IsString()
  @IsOptional()
  thumbnail_url?: string;

  @ApiProperty({
    description: '發布者／來源（如 YouTube、Threads）',
    example: 'Threads',
    required: false,
  })
  @IsString()
  @IsOptional()
  publisher?: string;

  @ApiProperty({
    description: 'OG 抓取狀態（僅允許 done 或 error）',
    enum: ['done', 'error'],
    example: 'done',
  })
  @IsString()
  @IsIn(['done', 'error'])
  og_status: 'done' | 'error';
}
