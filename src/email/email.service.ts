import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sgMail from '@sendgrid/mail';
import { SendTemplateEmailDto } from './dto/send-template-email.dto';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('SENDGRID_API_KEY');
    if (!apiKey) {
      throw new Error('SENDGRID_API_KEY is not set in environment variables');
    }
    sgMail.setApiKey(apiKey);
  }

  async sendTemplateEmail(
    dto: SendTemplateEmailDto,
  ): Promise<{ success: boolean; messageId?: string }> {
    try {
      const fromEmail = dto.fromEmail || 'noreply@vvee.it';

      const msg: sgMail.MailDataRequired = {
        to: dto.toEmail,
        from: {
          email: fromEmail,
          name: dto.fromName,
        },
        templateId: dto.templateId,
        // dynamicTemplateData 完全以請求中的內容為準（例如 { "name": "Ruka" }）
        dynamicTemplateData: dto.dynamicTemplateData,
      };

      const [response] = await sgMail.send(msg);
      const messageId = response.headers['x-message-id'] as string | undefined;

      this.logger.log(
        `Template email sent to ${dto.toEmail}. Message ID: ${messageId}`,
      );

      return {
        success: true,
        messageId,
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to send template email: ${error.message}`,
        error.stack,
      );

      if (error.response) {
        const { body, statusCode } = error.response;
        throw new BadRequestException({
          message: 'Failed to send email',
          error: body?.errors || error.message,
          statusCode,
        });
      }

      throw new BadRequestException({
        message: 'Failed to send email',
        error: error.message,
      });
    }
  }
}
