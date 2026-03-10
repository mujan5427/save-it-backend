import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty } from 'class-validator';

export class CheckEmailExistsDto {
  @ApiProperty({
    description: '要檢查是否存在於 user_bookmarks.creator_email 的 email',
    example: 'user@example.com',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;
}

