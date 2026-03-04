import { Injectable } from '@nestjs/common';
import { simpleParser } from 'mailparser';
import { BookmarksService } from '../bookmarks/bookmarks.service';
import { CloudflareQueueService } from '../cloudflare-queue/cloudflare-queue.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const linkifyIt = require('linkify-it');

export interface WebhookUploadedFile {
  fieldname: string;
  originalname: string;
  mimetype: string;
  size: number;
}

const linkify = linkifyIt();

/** 僅保留「真正的網頁 URL」：
 *  - 第一層：依副檔名排除圖片 / JS / CSS / 影音 / 字型 / 追蹤像素 / 一般 CDN 靜態資源
 *  - 第二層：僅接受 http / https 協定（排除 mailto 等）
 */
function isProbablyWebPageUrl(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    // 非合法 URL（或相對路徑），一律忽略
    return false;
  }

  // 第二層：協定過濾，只保留 http / https
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;

  // 第一層：副檔名過濾
  const pathname = url.pathname.toLowerCase();
  const lastDotIndex = pathname.lastIndexOf('.');
  if (lastDotIndex === -1) {
    // 沒有副檔名，大多可能是 HTML 頁面（例如 /posts/123），保留
    return true;
  }

  const ext = pathname.slice(lastDotIndex + 1);
  const blockedExtensions = new Set([
    // 圖片 / 追蹤像素
    'jpg',
    'jpeg',
    'png',
    'gif',
    'webp',
    'avif',
    'svg',
    'ico',
    // JS / CSS
    'js',
    'mjs',
    'cjs',
    'css',
    // 影音檔
    'mp4',
    'webm',
    'mov',
    'avi',
    'm4v',
    'wmv',
    'mp3',
    'wav',
    'ogg',
    'flac',
    // 字型
    'woff',
    'woff2',
    'ttf',
    'otf',
    'eot',
    // 一般常見靜態資源
    'zip',
    'rar',
    '7z',
    'tar',
    'gz',
    'pdf',
  ]);

  if (blockedExtensions.has(ext)) return false;

  return true;
}

/** 正規化為字串並移除 UTF-8 BOM，避免 linkify-it 無法辨識行首 URL（parsed.text 可能為 Buffer） */
function normalizeForLinkify(s: unknown): string {
  let str: string;
  if (s == null) str = '';
  else if (typeof s === 'string') str = s;
  else if (Buffer.isBuffer(s)) str = s.toString('utf8');
  else str = String(s);
  return str.replace(/^\uFEFF/, '');
}

/** 從純文字或 HTML 中擷取所有 URL，合併後去重（保留順序） */
function extractUrlsFromTextAndHtml(text: string, html: string): string[] {
  const fromText = linkify.match(normalizeForLinkify(text)) ?? [];
  const fromHtml = linkify.match(normalizeForLinkify(html)) ?? [];
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const m of [...fromText, ...fromHtml]) {
    const u = m.url;
    if (!seen.has(u) && isProbablyWebPageUrl(u)) {
      seen.add(u);
      urls.push(u);
    }
  }
  return urls;
}

@Injectable()
export class EmailService {
  constructor(
    private readonly bookmarksService: BookmarksService,
    private readonly cloudflareQueueService: CloudflareQueueService,
  ) {}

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

    // Cold data: raw MIME summary (avoid logging full body to prevent buffer/log overflow)
    const rawMime = data.email;
    console.log('\n--- Cold data (raw MIME) ---');
    if (rawMime != null && rawMime !== '') {
      const len = typeof rawMime === 'string' ? rawMime.length : 0;
      const preview =
        typeof rawMime === 'string'
          ? rawMime.slice(0, 200).replace(/\r?\n/g, ' ')
          : '';
      console.log('length:', len, 'bytes');
      console.log('preview:', preview + (len > 200 ? '...' : ''));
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
        const html = parsed.html ?? '';
        const maxPreview = 10000;
        console.log(
          'text:',
          text
            ? text.slice(0, maxPreview) +
                (text.length > maxPreview ? '...' : '')
            : '(empty)',
        );
        console.log(
          'html:',
          html
            ? html.slice(0, maxPreview) +
                (html.length > maxPreview ? '...' : '')
            : '(empty)',
        );
        const bookmarkUrls = extractUrlsFromTextAndHtml(text, html);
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
            if (result.success) {
              console.log(
                '[Bookmark] created bookmark id:',
                result.id,
                'url:',
                url,
              );
              if (result.shouldEnqueue && result.urlId) {
                this.cloudflareQueueService
                  .sendBookmarkMessage({ urlId: result.urlId, url })
                  .catch((err) => console.error('[Queue] send failed', err));
              }
            } else {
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
