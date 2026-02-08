import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsPositive, IsString, IsIn } from 'class-validator';

export class BindingUrlDto {
  @ApiProperty({
    description: '第三方平台類型',
    example: 'telegram',
    enum: ['telegram', 'discord', 'slack', 'line', 'whatsapp'],
  })
  @IsString()
  @IsIn(['telegram', 'discord', 'slack', 'line', 'whatsapp'])
  platform: string;

  @ApiProperty({
    description: '第三方平台用戶 ID',
    example: 987654321,
  })
  @IsNumber()
  @IsPositive()
  platformId: number;
}
