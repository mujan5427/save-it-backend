import { IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ClaimUrlOgDto {
  @ApiProperty({
    description: 'urls 表 ID（url_id），欲認領處理 OG 的列',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @IsUUID()
  id: string;
}
