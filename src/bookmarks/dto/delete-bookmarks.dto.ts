import { IsString, IsEmail, IsArray, ArrayMinSize } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class DeleteBookmarksDto {
  @ApiProperty({
    description: '要刪除的書籤 ID 陣列（user_bookmark.id）',
    example: ['550e8400-e29b-41d4-a716-446655440000'],
    type: [String],
  })
  @IsArray()
  @ArrayMinSize(1)
  ids: string[];

  @ApiProperty({
    description: '已登入使用者的 email（僅會刪除屬於此使用者的書籤）',
    example: 'user@example.com',
  })
  @IsString()
  @IsEmail()
  creator_email: string;
}
