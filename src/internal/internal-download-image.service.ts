import { Injectable, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { launchPuppeteer } from 'crawlee';
import { createHash } from 'crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

export interface DownloadImageApiResponse {
  /** R2 object key (e.g. images/xxx.png) for later retrieval */
  key: string;
}

const R2_KEY_PREFIX = 'images';

const CONTENT_TYPE_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'image/avif': '.avif',
};

function getExtension(contentType: string | undefined, url: string): string {
  if (contentType) {
    const ext =
      CONTENT_TYPE_TO_EXT[contentType.toLowerCase().split(';')[0].trim()];
    if (ext) return ext;
  }
  const match = url.match(/\.(png|jpe?g|gif|webp|svg|avif)(\?|$)/i);
  return match ? '.' + match[1].toLowerCase() : '.png';
}

function getContentType(ext: string): string {
  const map: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.avif': 'image/avif',
  };
  return map[ext] ?? 'application/octet-stream';
}

@Injectable()
export class InternalDownloadImageService {
  constructor(private readonly config: ConfigService) {}

  /**
   * Use Puppeteer to request the image URL, then upload the response body to Cloudflare R2.
   * Returns the R2 object key for later retrieval.
   */
  async download(imageUrl: string): Promise<DownloadImageApiResponse> {
    const trimmed = imageUrl.trim();
    if (!trimmed) {
      throw new HttpException({ message: 'url is required' }, 400);
    }

    const endpoint =
      this.config.get<string>('CF_R2_ENDPOINT') ??
      (this.config.get<string>('CF_ACCOUNT_ID')
        ? `https://${this.config.get<string>('CF_ACCOUNT_ID')}.r2.cloudflarestorage.com`
        : '');
    const bucket = this.config.get<string>('CF_R2_BUCKET_NAME');
    const accessKeyId = this.config.get<string>('CF_R2_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('CF_R2_SECRET_ACCESS_KEY');

    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
      throw new HttpException(
        {
          message:
            'R2 設定不完整：需設定 CF_R2_ENDPOINT、CF_R2_BUCKET_NAME、CF_R2_ACCESS_KEY_ID、CF_R2_SECRET_ACCESS_KEY',
        },
        500,
      );
    }

    const launchOptions: {
      headless: true;
      args?: string[];
      executablePath?: string;
    } = {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--no-zygote',
        '--disable-gpu',
        '--single-process',
      ],
    };
    if (process.env.PUPPETEER_EXECUTABLE_PATH) {
      launchOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
    }

    let browser;
    let loadedUrl = trimmed;
    let id: string;
    let buffer: Buffer;
    try {
      browser = await launchPuppeteer({ launchOptions });
      const page = await browser.newPage();

      const response = await page.goto(trimmed, {
        waitUntil: 'load',
        timeout: 20000,
      });

      if (!response || !response.ok()) {
        const status = response?.status() ?? 0;
        throw new Error(`Image request failed: HTTP ${status}`);
      }

      loadedUrl = page.url();
      const buf = await response.buffer();
      buffer = Buffer.from(buf);
      const contentType = response.headers()['content-type'];
      const ext = getExtension(contentType, loadedUrl);
      id =
        createHash('sha256')
          .update(trimmed + Date.now())
          .digest('hex')
          .slice(0, 16) + ext;

      await browser.close();
      browser = undefined;
    } catch (err) {
      if (browser) {
        try {
          await browser.close();
        } catch {
          // ignore
        }
      }
      const message =
        err instanceof Error ? err.message : 'Download image failed';
      throw new HttpException({ message }, 502);
    }

    const key = `${R2_KEY_PREFIX}/${id}`;
    const s3 = new S3Client({
      region: 'auto',
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: true,
    });

    const ext = id.substring(16); // id is 16-char hash + extension e.g. ".png"
    try {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: buffer,
          ContentType: getContentType(ext),
        }),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'R2 upload failed';
      throw new HttpException({ message }, 502);
    }

    return { key };
  }
}
