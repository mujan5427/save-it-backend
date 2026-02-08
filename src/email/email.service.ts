import { Injectable } from '@nestjs/common';

export interface WebhookUploadedFile {
  fieldname: string;
  originalname: string;
  mimetype: string;
  size: number;
}

@Injectable()
export class EmailService {
  private truncate(str: unknown, max = 200): string {
    if (str == null) return '';
    const s = String(str);
    return s.length <= max ? s : s.slice(0, max) + '...';
  }

  logWebhookData(
    data: any,
    files: WebhookUploadedFile[] = [],
    contentType?: string,
  ) {
    console.log('\n=== SendGrid Inbound Parse Webhook Data ===');
    console.log('Timestamp:', new Date().toISOString());
    if (contentType != null) {
      console.log('Content-Type:', contentType);
    }

    if (data == null || typeof data !== 'object') {
      console.log('Received Data (raw):', data);
      this.logFiles(files);
      console.log('==========================================\n');
      return;
    }

    console.log('Received Data:');
    console.log(JSON.stringify(data, null, 2));
    console.log('\n--- Individual Fields ---');

    if (data.headers != null) {
      console.log('Headers:', this.truncate(data.headers));
    }
    if (data.from != null) console.log('From:', data.from);
    if (data.to != null) console.log('To:', data.to);
    if (data.subject != null) console.log('Subject:', data.subject);
    if (data.text != null) console.log('Text Body:', this.truncate(data.text));
    if (data.html != null) console.log('HTML Body:', this.truncate(data.html));
    if (data.attachments != null) console.log('Attachments Count:', data.attachments);
    if (data.spam_score != null) console.log('Spam Score:', data.spam_score);
    if (data.sender_ip != null) console.log('Sender IP:', data.sender_ip);
    if (data.envelope != null) {
      try {
        const envelope =
          typeof data.envelope === 'string'
            ? JSON.parse(data.envelope)
            : data.envelope;
        console.log('Envelope:', JSON.stringify(envelope, null, 2));
      } catch {
        console.log('Envelope (raw):', data.envelope);
      }
    }
    const attachmentInfo = data['attachment-info'];
    if (attachmentInfo != null) {
      try {
        const parsed =
          typeof attachmentInfo === 'string'
            ? JSON.parse(attachmentInfo)
            : attachmentInfo;
        console.log('Attachment Info:', JSON.stringify(parsed, null, 2));
      } catch {
        console.log('Attachment Info (raw):', attachmentInfo);
      }
    }

    this.logFiles(files);
    console.log('==========================================\n');
  }

  private logFiles(files: WebhookUploadedFile[]) {
    if (files.length === 0) return;
    console.log('\n--- Uploaded Files ---');
    for (const f of files) {
      console.log({
        fieldname: f.fieldname,
        originalname: f.originalname,
        mimetype: f.mimetype,
        size: f.size,
      });
    }
  }
}
