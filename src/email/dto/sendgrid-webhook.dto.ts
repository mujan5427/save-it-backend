import { ApiProperty } from '@nestjs/swagger';

/**
 * SendGrid Inbound Parse Webhook DTO
 * 參考: https://www.twilio.com/docs/sendgrid/for-developers/parsing-email/setting-up-the-inbound-parse-webhook
 */
export class SendGridWebhookDto {
  @ApiProperty({
    description: 'The raw headers of the email',
    required: false,
  })
  headers?: string;

  @ApiProperty({
    description: 'The verification results of any DKIM and domain keys signatures in the message',
    required: false,
  })
  dkim?: string;

  @ApiProperty({
    description: 'The identifiers of the attachments included in the email message',
    required: false,
  })
  'content-ids'?: string;

  @ApiProperty({
    description: 'A JSON object containing the email address of the recipient extracted from the message headers',
    required: false,
  })
  to?: string;

  @ApiProperty({
    description: 'The text-formatted form of the email message body',
    required: false,
  })
  text?: string;

  @ApiProperty({
    description: 'The HTML-formatted form of the email message body, if provided',
    required: false,
  })
  html?: string;

  @ApiProperty({
    description: 'The email sender extracted from the message headers',
    required: false,
  })
  from?: string;

  @ApiProperty({
    description: 'The IP address from which the email message was sent',
    required: false,
  })
  sender_ip?: string;

  @ApiProperty({
    description: 'The content of the report SpamAssassin generates',
    required: false,
  })
  spam_report?: string;

  @ApiProperty({
    description: 'A JSON object that represents the SMTP envelope',
    required: false,
  })
  envelope?: string;

  @ApiProperty({
    description: 'The number of attachments included in email message',
    required: false,
  })
  attachments?: string;

  @ApiProperty({
    description: 'The subject line of the email message',
    required: false,
  })
  subject?: string;

  @ApiProperty({
    description: 'The SpamAssassin rating that determines if it considers this message spam',
    required: false,
  })
  spam_score?: string;

  @ApiProperty({
    description: 'A JSON object that contain one object for each attachment',
    required: false,
  })
  'attachment-info'?: string;

  @ApiProperty({
    description: 'A JSON object that contains the character sets of the values extracted from the message',
    required: false,
  })
  charsets?: string;

  @ApiProperty({
    description: 'The results of the Sender Policy Framework verification of the message sender and receiving IP address',
    required: false,
  })
  SPF?: string;

  @ApiProperty({
    description: 'A string containing the email headers, date, body, and attachments (Raw format only)',
    required: false,
  })
  email?: string;
}
