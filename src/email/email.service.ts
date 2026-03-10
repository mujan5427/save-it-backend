import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sgMail from '@sendgrid/mail';
import { simpleParser } from 'mailparser';
import { BookmarksService } from '../bookmarks/bookmarks.service';
import { CloudflareQueueService } from '../cloudflare-queue/cloudflare-queue.service';
import { BLOCKED_URL_EXTENSIONS } from './url-filters';
import { BLOCKED_URL_DOMAINS } from './domain-blacklist';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const linkifyIt = require('linkify-it');
import { SendTemplateEmailDto } from './dto/send-template-email.dto';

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

  // 第三層：網域黑名單過濾（完全比對 hostname）
  const hostname = url.hostname.toLowerCase();
  if (BLOCKED_URL_DOMAINS.has(hostname)) return false;

  // 第一層：副檔名過濾
  const pathname = url.pathname.toLowerCase();
  const lastDotIndex = pathname.lastIndexOf('.');
  if (lastDotIndex === -1) {
    // 沒有副檔名，大多可能是 HTML 頁面（例如 /posts/123），保留
    return true;
  }

  const ext = pathname.slice(lastDotIndex + 1);
  if (BLOCKED_URL_EXTENSIONS.has(ext)) return false;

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

/** 正規化 path 用於比較：去掉尾端斜線，空則為 '/' */
function normalizePathForCompare(url: URL): string {
  const path = url.pathname.replace(/\/+$/, '');
  return path || '/';
}

/** 取得 (protocol, domain, path) 鍵，用於「相同 path 只留一筆」分組 */
function getProtocolDomainPathKey(url: URL): string {
  const domain = url.hostname.toLowerCase();
  const path = normalizePathForCompare(url);
  return `${url.protocol}//${domain}${path}`;
}

/** A 是 B 的子集合：protocol、domain 相同，且 A 的 path 是 B 的 path 的嚴格前綴 */
function isUrlSubsetOf(urlA: string, urlB: string): boolean {
  try {
    const a = new URL(urlA);
    const b = new URL(urlB);
    if (a.protocol !== b.protocol) return false;
    if (a.hostname.toLowerCase() !== b.hostname.toLowerCase()) return false;
    const pathA = normalizePathForCompare(a);
    const pathB = normalizePathForCompare(b);
    if (pathA === pathB) return false;
    return pathB.startsWith(pathA) && pathB[pathA.length] === '/';
  } catch {
    return false;
  }
}

/** 從純文字或 HTML 中擷取所有 URL，合併後去重（保留順序）；並排除 path 子集合、相同 protocol+domain+path 只留一筆（優先無 query/hash） */
function extractUrlsFromTextAndHtml(text: string, html: string): string[] {
  const fromText = linkify.match(normalizeForLinkify(text)) ?? [];
  const fromHtml = linkify.match(normalizeForLinkify(html)) ?? [];
  const seen = new Set<string>();
  let urls: string[] = [];
  for (const m of [...fromText, ...fromHtml]) {
    const u = m.url;
    if (!seen.has(u) && isProbablyWebPageUrl(u)) {
      seen.add(u);
      urls.push(u);
    }
  }

  // 步驟一：排除子集合（若 u 是某個 v 的 path 子集合則排除 u）
  urls = urls.filter((u) => !urls.some((v) => v !== u && isUrlSubsetOf(u, v)));

  // 步驟二：相同 (protocol, domain, path) 只留一筆，優先保留無 query、無 hash 者
  const keyToUrls = new Map<string, string[]>();
  for (const u of urls) {
    try {
      const url = new URL(u);
      const key = getProtocolDomainPathKey(url);
      const list = keyToUrls.get(key) ?? [];
      list.push(u);
      keyToUrls.set(key, list);
    } catch {
      // 解析失敗的單獨一組
      const key = `_raw:${u}`;
      keyToUrls.set(key, [u]);
    }
  }
  const keyToChosen = new Map<string, string>();
  for (const [key, list] of keyToUrls) {
    if (key.startsWith('_raw:')) {
      keyToChosen.set(key, list[0]);
      continue;
    }
    const canonical = list.find((u) => {
      try {
        const url = new URL(u);
        return url.search === '' && url.hash === '';
      } catch {
        return false;
      }
    });
    keyToChosen.set(key, canonical ?? list[0]);
  }
  const seenKeys = new Set<string>();
  const result: string[] = [];
  for (const u of urls) {
    try {
      const url = new URL(u);
      const key = getProtocolDomainPathKey(url);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        result.push(keyToChosen.get(key)!);
      }
    } catch {
      const key = `_raw:${u}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        result.push(u);
      }
    }
  }
  return result;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly bookmarksService: BookmarksService,
    private readonly cloudflareQueueService: CloudflareQueueService,
    private readonly configService: ConfigService,
  ) {
    const apiKey = this.configService.get<string>('SENDGRID_API_KEY');
    if (!apiKey) {
      throw new Error('SENDGRID_API_KEY is not set in environment variables');
    }
    sgMail.setApiKey(apiKey);
  }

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
