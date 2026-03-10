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
import { BookmarksService } from '../bookmarks/bookmarks.service';
import { InternalSecretGuard } from './guards/internal-secret.guard';
import { CheckEmailExistsDto } from './dto/check-email-exists.dto';

@ApiTags('internal')
@Controller('internal/email')
@UseGuards(InternalSecretGuard)
export class InternalEmailController {
  constructor(
    private readonly emailService: EmailService,
    private readonly bookmarksService: BookmarksService,
  ) {}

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

  @Post('creator-exists')
  @ApiOperation({
    summary: '檢查 email 是否曾出現在 user_bookmarks.creator_email（internal）',
    description:
      '依照指定的 email 檢查 user_bookmarks.creator_email 是否有任何未軟刪除（deletedAt IS NULL）的紀錄，回傳 exists 與 count。需帶 INTERNAL_SECRET 對應的 x-internal-secret header。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰，與環境變數 INTERNAL_SECRET 一致',
    required: true,
  })
  @ApiBody({
    type: CheckEmailExistsDto,
    description: '要檢查的 email',
  })
  @ApiResponse({
    status: 200,
    description: '成功回傳該 email 是否已存在於 user_bookmarks.creator_email 中，以及符合條件的筆數',
    schema: {
      type: 'object',
      properties: {
        exists: { type: 'boolean', example: true },
        count: { type: 'number', example: 3 },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - email 格式錯誤',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - x-internal-secret 不存在或錯誤',
  })
  async checkCreatorEmail(@Body() dto: CheckEmailExistsDto) {
    const email = dto.email.trim();
    const count = await this.bookmarksService.countByCreatorEmail(email);
    return {
      exists: count > 0,
      count,
    };
  }
}

