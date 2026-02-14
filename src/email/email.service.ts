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
    const ts = new Date().toISOString();
    console.log('\n=== SendGrid Inbound Parse Webhook ===');
    console.log('Timestamp:', ts);
    if (contentType != null) {
      console.log('Content-Type:', contentType);
    }

    if (data == null || typeof data !== 'object') {
      console.log('[熱資料] (data 非物件) Received:', data);
      console.log('[冷資料] (無 raw MIME)');
      this.logFiles(files);
      console.log('==========================================\n');
      return;
    }

    // 熱資料：envelope.from、text（常用、精簡）
    console.log('\n--- 熱資料 ---');
    let envelopeFrom: string | undefined;
    if (data.envelope != null) {
      try {
        const envelope =
          typeof data.envelope === 'string'
            ? JSON.parse(data.envelope)
            : data.envelope;
        envelopeFrom = envelope?.from;
        console.log('envelope.from:', envelopeFrom ?? '(無)');
      } catch {
        console.log('envelope.from: (parse 失敗)', data.envelope);
      }
    } else {
      console.log('envelope.from: (無)');
    }
    console.log('text:', data.text != null ? data.text : '(無)');

    // 冷資料：完整 raw MIME（SendGrid 欄位名為 email）
    console.log('\n--- 冷資料（完整 raw MIME）---');
    const rawMime = data.email;
    if (rawMime != null && rawMime !== '') {
      console.log(rawMime);
    } else {
      console.log('(無 email 欄位或為空)');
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
