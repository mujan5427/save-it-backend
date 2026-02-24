import { Injectable, HttpException } from '@nestjs/common';
import { launchPuppeteer } from 'crawlee';
import { createHash } from 'crypto';
import { R2UploadService } from './r2-upload.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sharp = require('sharp') as typeof import('sharp');

export interface DownloadImageApiResponse {
  key: string;
}

const JPEG_QUALITY = 70;

@Injectable()
export class InternalDownloadImageService {
  constructor(private readonly r2Upload: R2UploadService) {}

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
    await this.r2Upload.uploadToR2(key, buffer, 'image/jpeg');
    console.log('[Download Image] uploaded to R2', key);
    return { key };
  }
}
