import { IsString, IsEmail, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AssignBookmarkCategoryDto {
  @ApiProperty({
    description: '已登入使用者的 email（僅允許更新屬於此使用者的書籤）',
    example: 'user@example.com',
  })
  @IsString()
  @IsEmail()
  creator_email: string;

  @ApiPropertyOptional({
    description: '分類 ID；傳 null 或省略表示將書籤移出分類。一個書籤僅能屬於一個分類。',
    example: '550e8400-e29b-41d4-a716-446655440000',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, v) => v != null && v !== '')
  @IsUUID()
  category_id?: string | null;
}
