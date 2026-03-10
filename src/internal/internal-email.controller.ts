import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBody,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { EmailService } from '../email/email.service';
import { SendTemplateEmailDto } from '../email/dto/send-template-email.dto';
import { InternalSecretGuard } from './guards/internal-secret.guard';

@ApiTags('internal')
@Controller('internal/email')
@UseGuards(InternalSecretGuard)
export class InternalEmailController {
  constructor(private readonly emailService: EmailService) {}

  @Post('send-template')
  @ApiOperation({
    summary: '使用 SendGrid Template 發送單一 Email（內部）',
    description:
      '內部 API，透過 SendGrid Dynamic Template 發送一封郵件。需帶 INTERNAL_SECRET 對應的 x-internal-secret header。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰，與環境變數 INTERNAL_SECRET 一致',
    required: true,
  })
  @ApiBody({
    type: SendTemplateEmailDto,
    description:
      '發送 Template Email 的請求參數（收件人 email、templateId、dynamicTemplateData、發信人 email/name）。收件人相關變數請全部放在 dynamicTemplateData 裡（例如 name）。',
  })
  @ApiResponse({
    status: 200,
    description: 'Email sent successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
        messageId: {
          type: 'string',
          example: 'abc123',
          description: 'SendGrid 回傳的訊息 ID（若有的話）',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Invalid email data or SendGrid error',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - x-internal-secret 不存在或錯誤',
  })
  async sendTemplateEmail(@Body() dto: SendTemplateEmailDto) {
    return this.emailService.sendTemplateEmail(dto);
  }
}

