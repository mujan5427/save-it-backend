import { Injectable } from '@nestjs/common';
import { simpleParser } from 'mailparser';
import { BookmarksService } from '../bookmarks/bookmarks.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const linkifyIt = require('linkify-it');

export interface WebhookUploadedFile {
  fieldname: string;
  originalname: string;
  mimetype: string;
  size: number;
}

const linkify = linkifyIt();

@Injectable()
export class EmailService {
  constructor(private readonly bookmarksService: BookmarksService) {}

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
        const envelopeFrom = (
          parsed.from?.value?.[0]?.address ??
          parsed.from?.text ??
          '(none)'
        ).trim();
        console.log('envelope.from:', envelopeFrom);
        const text = parsed.text ?? '';
        const linkMatches = linkify.match(text) ?? [];
        const bookmarkUrls = linkMatches.map((m) => m.url);
        console.log(
          'bookmark url:',
          bookmarkUrls.length > 0 ? bookmarkUrls : '(no links)',
        );

        // 建立書籤：每個 URL 一筆，共用 envelopeFrom 作為 creator_email
        if (bookmarkUrls.length > 0 && envelopeFrom !== '(none)') {
          for (const url of bookmarkUrls) {
            const result = await this.bookmarksService.createBookmark({
              url,
              creator_email: envelopeFrom,
            });
            if (!result.success) {
              console.log('[Bookmark] create failed for', url, result.message);
            }
          }
        }
      } catch (err) {
        console.log('envelope.from: (parse error)', err);
        console.log('bookmark url: (parse error)');
      }
    } else {
      console.log('envelope.from: (none, no raw MIME to parse)');
      console.log('bookmark url: (none, no raw MIME to parse)');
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
