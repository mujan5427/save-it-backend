import {
  ForbiddenException,
  Controller,
  Post,
  Body,
  Req,
  UseInterceptors,
  UploadedFiles,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiConsumes,
  ApiBody,
  ApiHeader,
} from '@nestjs/swagger';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { EmailService, WebhookUploadedFile } from './email.service';
import { SendGridWebhookDto } from './dto/sendgrid-webhook.dto';

/** SendGrid Inbound Parse 使用 multipart/form-data，單檔最大 30MB */
const MULTER_LIMIT_MB = 31;

@ApiTags('email')
@Controller('email')
export class EmailController {
  constructor(
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
  ) {}

  private assertWebhookSecret(request: Request): void {
    const expectedSecret = this.configService.get<string>(
      'SENDGRID_INBOUND_WEBHOOK_SECRET',
    );
    if (!expectedSecret) {
      throw new ForbiddenException('Webhook secret is not configured');
    }

    const providedHeader = request.headers['x-webhook-secret'];
    const providedSecret =
      typeof providedHeader === 'string' ? providedHeader : undefined;
    if (!providedSecret) {
      throw new ForbiddenException('Missing x-webhook-secret header');
    }

    const expectedBuffer = Buffer.from(expectedSecret, 'utf8');
    const providedBuffer = Buffer.from(providedSecret, 'utf8');
    if (
      expectedBuffer.length !== providedBuffer.length ||
      !timingSafeEqual(expectedBuffer, providedBuffer)
    ) {
      throw new ForbiddenException('Invalid webhook secret');
    }
  }

  @ApiOperation({
    summary: '接收 SendGrid Inbound Parse Webhook',
    description:
      '接收 SendGrid Inbound Parse webhook。SendGrid 使用 multipart/form-data。驗證：請在反向代理或 SendGrid 設定中帶入 Header `x-webhook-secret`（值須與環境變數 SENDGRID_INBOUND_WEBHOOK_SECRET 一致）；勿使用 query string 傳 secret，以免被 access log 記錄。',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    type: SendGridWebhookDto,
    description: 'SendGrid Inbound Parse Webhook 表單欄位',
    examples: {
      defaultFormat: {
        summary: 'Default 格式',
        value: {
          headers: 'Received: by mx0047p1mdw1.sendgrid.net...',
          dkim: '{@sendgrid.com : pass}',
          'content-ids': '{"ii_1562e2169c132d83":"attachment1"}',
          to: 'example@example.com',
          text: "Here's an email with multiple attachments",
          html: '<div>Here\'s an email with multiple attachments</div>',
          from: 'Sender Name <example@example.com>',
          sender_ip: '209.85.223.169',
          envelope: '{"to":["example@example.com"],"from":"example@example.com"}',
          attachments: '2',
          subject: 'Different File Types',
          spam_score: '2.597',
          'attachment-info':
            '{"attachment2":{"filename":"DockMcWordface.docx","type":"application/vnd.openxmlformats-officedocument.wordprocessingml.document"},"attachment1":{"filename":"MG_2359.jpg","type":"image/jpeg"}}',
          charsets: '{"to":"UTF-8","html":"UTF-8","subject":"UTF-8","from":"UTF-8","text":"UTF-8"}',
          SPF: 'pass',
        },
      },
    },
  })
  @ApiHeader({
    name: 'x-webhook-secret',
    description:
      '必須與環境變數 SENDGRID_INBOUND_WEBHOOK_SECRET 相同（僅接受此 header，不接受 query）',
    required: true,
  })
  @ApiResponse({
    status: 200,
    description: '成功接收 webhook 資料',
    schema: {
      example: {
        success: true,
        message: 'Webhook received and logged',
      },
    },
  })
  @Post('webhook')
  @UseInterceptors(
    AnyFilesInterceptor({
      limits: { fileSize: MULTER_LIMIT_MB * 1024 * 1024 },
    }),
  )
  async handleWebhook(
    @Req() req: Request,
    @Body() data: any,
    @UploadedFiles() files?: WebhookUploadedFile[],
  ) {
    this.assertWebhookSecret(req);

    const contentType = req.headers['content-type'] ?? '(none)';
    await this.emailService.logWebhookData(data ?? {}, files ?? [], contentType);

    return {
      success: true,
      message: 'Webhook received and logged',
    };
  }
}
