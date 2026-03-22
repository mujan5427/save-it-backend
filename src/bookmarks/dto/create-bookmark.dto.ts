import { IsString, IsUrl } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBookmarkDto {
  @ApiProperty({
    description: '書籤 URL（建立者身分由 Authorization Bearer JWT 解析，不接受 body 帶入 email）',
    example: 'https://example.com',
  })
  @IsString()
  @IsUrl()
  url: string;
}
