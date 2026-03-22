import { IsString, IsEmail, IsUrl, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateBookmarkDto {
  @ApiProperty({
    description: '書籤 URL',
    example: 'https://example.com',
  })
  @IsString()
  @IsUrl()
  url: string;

  @ApiPropertyOptional({
    description: '建立者 Email',
    example: 'user@example.com',
  })
  @IsOptional()
  @IsString()
  @IsEmail()
  creator_email?: string;
}
