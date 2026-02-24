import { IsString, IsEmail, IsOptional, IsUrl, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateBookmarkCustomDto {
  @ApiProperty({
    description: '已登入使用者的 email（僅允許更新屬於此使用者的書籤）',
    example: 'user@example.com',
  })
  @IsString()
  @IsEmail()
  creator_email: string;

  @ApiPropertyOptional({
    description: '自訂標題；傳 null 或空字串可清除',
    example: 'My custom title',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== '')
  @IsString()
  custom_title?: string | null;

  @ApiPropertyOptional({
    description: '自訂圖片 URL；傳 null 或空字串可清除',
    example: 'https://example.com/image.jpg',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== '')
  @IsUrl()
  custom_cover_photo_url?: string | null;
}
