import { Injectable } from '@nestjs/common';
import { simpleParser } from 'mailparser';

export interface WebhookUploadedFile {
  fieldname: string;
  originalname: string;
  mimetype: string;
  size: number;
}

@Injectable()
export class EmailService {
  async logWebhookData(
    data: any,
    files: WebhookUploadedFile[] = [],
    contentType?: string,
  ): Promise<void> {
    const ts = new Date().toISOString();
    console.log('\n=== SendGrid Inbound Parse Webhook ===');
    console.log('Timestamp:', ts);
    if (contentType != null) {
      console.log('Content-Type:', contentType);
    }

    if (data == null || typeof data !== 'object') {
      console.log('[Cold] No object received:', data);
      this.logFiles(files);
      console.log('==========================================\n');
      return;
    }

    // Cold data: full raw MIME (SendGrid field: email)
    const rawMime = data.email;
    console.log('\n--- Cold data (full raw MIME) ---');
    if (rawMime != null && rawMime !== '') {
      console.log(rawMime);
    } else {
      console.log('(no email field or empty)');
    }

    // Hot data: envelope.from, text (decoded from cold data via mailparser)
    console.log('\n--- Hot data (parsed from raw MIME via mailparser) ---');
    if (rawMime != null && rawMime !== '') {
      try {
        const parsed = await simpleParser(rawMime);
        const envelopeFrom =
          parsed.from?.value?.[0]?.address ?? parsed.from?.text ?? '(none)';
        console.log('envelope.from:', envelopeFrom);
        console.log('text:', parsed.text ?? '(none)');
      } catch (err) {
        console.log('envelope.from: (parse error)', err);
        console.log('text: (parse error)');
      }
    } else {
      console.log('envelope.from: (none, no raw MIME to parse)');
      console.log('text: (none, no raw MIME to parse)');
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
