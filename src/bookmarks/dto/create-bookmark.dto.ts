import { IsString, IsOptional, IsObject } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBookmarkDto {
  @ApiProperty({
    description: '書籤的 URL',
    example: 'https://example.com',
    required: false,
  })
  @IsString()
  @IsOptional()
  url?: string;

  @ApiProperty({
    description: 'Telegram 訊息資料',
    required: false,
  })
  @IsObject()
  @IsOptional()
  telegramMessage?: any;

  @ApiProperty({
    description: '文字內容，如果包含有效的 URL 將被提取',
    example: 'Check out https://example.com for more info',
    required: false,
  })
  @IsString()
  @IsOptional()
  text?: string;
}
