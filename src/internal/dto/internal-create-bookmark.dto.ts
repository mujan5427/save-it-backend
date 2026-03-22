import { IsEmail, IsString, IsUrl } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class InternalCreateBookmarkDto {
  @ApiProperty({
    description: '書籤原始 URL（寫入 urls.original_url）',
    example: 'https://example.com',
  })
  @IsString()
  @IsUrl()
  original_url: string;

  @ApiProperty({
    description: '建立者 Email',
    example: 'user@example.com',
  })
  @IsString()
  @IsEmail()
  creator_email: string;
}
