import { IsString, IsEmail, IsUrl } from 'class-validator';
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
}
