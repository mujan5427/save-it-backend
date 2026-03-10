import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsObject,
} from 'class-validator';

export class SendTemplateEmailDto {
  @ApiProperty({
    description: 'Recipient email address',
    example: 'user@example.com',
  })
  @IsEmail()
  @IsNotEmpty()
  toEmail: string;

  @ApiProperty({
    description: 'SendGrid Dynamic Template ID',
    example: 'd-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  })
  @IsString()
  @IsNotEmpty()
  templateId: string;

  @ApiProperty({
    description:
      'Dynamic template data object. 會自動補上收件人名稱欄位（例如 name），供模板使用。',
    example: {
      name: 'User Name',
      code: '123456',
    },
  })
  @IsObject()
  @IsNotEmpty()
  dynamicTemplateData: Record<string, any>;

  @ApiPropertyOptional({
    description:
      'Sender email address (must be verified in SendGrid). If omitted, a default configured sender will be used.',
    example: 'no-reply@example.com',
  })
  @IsEmail()
  @IsOptional()
  fromEmail?: string;

  @ApiPropertyOptional({
    description: 'Sender name',
    example: 'Save It',
  })
  @IsString()
  @IsOptional()
  fromName?: string;
}

