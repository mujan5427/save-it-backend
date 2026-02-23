import { Injectable, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { launchPuppeteer } from 'crawlee';
import { createHash } from 'crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sharp = require('sharp') as typeof import('sharp');

export interface DownloadImageApiResponse {
  key: string;
}

const JPEG_QUALITY = 70;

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

    console.log('[Download Image] start', trimmed);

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

      console.log('[Download Image] response', response);

      if (!response || !response.ok()) {
        const status = response?.status() ?? 0;
        throw new Error(`Image request failed: HTTP ${status}`);
      }

      loadedUrl = page.url();
      const buf = await response.buffer();
      const rawBuffer = Buffer.from(buf);
      buffer = await sharp(rawBuffer)
        .jpeg({ quality: JPEG_QUALITY })
        .toBuffer();
      id =
        createHash('sha256')
          .update(trimmed + Date.now())
          .digest('hex')
          .slice(0, 16) + '.jpg';

      console.log('[Download Image] fetched and processed', loadedUrl, '→', id);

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
      console.warn('[Download Image] fetch failed', trimmed, message);
      throw new HttpException({ message }, 502);
    }

    const key = id;
    const s3 = new S3Client({
      region: 'auto',
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: true,
    });

    try {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: buffer,
          ContentType: 'image/jpeg',
        }),
      );
      console.log('[Download Image] uploaded to R2', key);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'R2 upload failed';
      console.warn('[Download Image] R2 upload failed', key, message);
      throw new HttpException({ message }, 502);
    }

    return { key };
  }
}
