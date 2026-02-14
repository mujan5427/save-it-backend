import { IsString, IsOptional, IsEmail, IsUrl } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBookmarkDto {
  @ApiProperty({
    description: '書籤 URL',
    example: 'https://example.com',
  })
  @IsString()
  @IsUrl()
  url: string;

  @ApiProperty({
    description: '建立者 Email',
    example: 'user@example.com',
  })
  @IsString()
  @IsEmail()
  creator_email: string;

  @ApiProperty({
    description: '封面圖片 URL',
    example: 'https://example.com/cover.jpg',
    required: false,
  })
  @IsString()
  @IsOptional()
  @IsUrl()
  cover_photo_url?: string;

  @ApiProperty({
    description: '書籤標題',
    example: 'My Bookmark',
    required: false,
  })
  @IsString()
  @IsOptional()
  title?: string;
}
