import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateNoteDto {
  @ApiProperty({
    description: '使用者想要傳遞的書籤連結或內容',
    example: 'https://example.com/article',
    maxLength: 8192,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(8192)
  content_url: string;

  @ApiPropertyOptional({
    description: '達標人數門檻（1–30）',
    default: 1,
    minimum: 1,
    maximum: 30,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  threshold?: number;
}
