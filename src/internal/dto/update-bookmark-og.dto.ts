import { IsString, IsOptional, IsIn, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateBookmarkOgDto {
  @ApiProperty({
    description: '書籤 ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @IsUUID()
  id: string;

  @ApiProperty({
    description: 'OG 標題',
    example: 'Example Page Title',
    required: false,
  })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiProperty({
    description: 'OG 封面圖片 URL',
    example: 'https://example.com/og-image.jpg',
    required: false,
  })
  @IsString()
  @IsOptional()
  cover_photo_url?: string;

  @ApiProperty({
    description: 'OG 抓取狀態（僅允許 done 或 error）',
    enum: ['done', 'error'],
    example: 'done',
  })
  @IsString()
  @IsIn(['done', 'error'])
  og_status: 'done' | 'error';
}
